import React, { useState, useMemo, useCallback } from 'react';
import Papa from 'papaparse';
import { Upload, Download, RotateCcw, Search, Loader2 } from 'lucide-react';
import './App.css';

interface Book {
  Title: string;
  Author: string;
  Genre: string;
  PublishedYear: number;
  ISBN: string;
}

interface ModifiedCell {
  rowIndex: number;
  column: string;
  originalValue: string | number;
  newValue: string | number;
}

function App() {
  const [books, setBooks] = useState<Book[]>([]);
  const [originalBooks, setOriginalBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [sortColumn, setSortColumn] = useState<keyof Book | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [modifiedCells, setModifiedCells] = useState<ModifiedCell[]>([]);
  const [editingCell, setEditingCell] = useState<{row: number, column: string} | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(50);

  // Get unique genres for filter dropdown
  const genres = useMemo(() => {
    const uniqueGenres = [...new Set(books.map(book => book.Genre))];
    return uniqueGenres.sort();
  }, [books]);

  // Get unique years for filter dropdown
  const years = useMemo(() => {
    const uniqueYears = [...new Set(books.map(book => book.PublishedYear))];
    return uniqueYears.sort((a, b) => b - a);
  }, [books]);

  // Filter and sort books
  const filteredAndSortedBooks = useMemo(() => {
    let filtered = books.filter(book => {
      const matchesSearch = searchTerm === '' || 
        Object.values(book).some(value => 
          value.toString().toLowerCase().includes(searchTerm.toLowerCase())
        );
      const matchesGenre = genreFilter === '' || book.Genre === genreFilter;
      const matchesYear = yearFilter === '' || book.PublishedYear.toString() === yearFilter;
      
      return matchesSearch && matchesGenre && matchesYear;
    });

    if (sortColumn) {
      filtered.sort((a, b) => {
        const aVal = a[sortColumn];
        const bVal = b[sortColumn];
        
        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortDirection === 'asc' 
            ? aVal.localeCompare(bVal)
            : bVal.localeCompare(aVal);
        }
        
        if (typeof aVal === 'number' && typeof bVal === 'number') {
          return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
        }
        
        return 0;
      });
    }

    return filtered;
  }, [books, searchTerm, genreFilter, yearFilter, sortColumn, sortDirection]);

  // Pagination
  const totalPages = Math.ceil(filteredAndSortedBooks.length / itemsPerPage);
  const paginatedBooks = filteredAndSortedBooks.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Handle CSV upload
  const handleFileUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    Papa.parse(file, {
      header: true,
      complete: (results) => {
        const bookData = results.data as Book[];
        // Convert PublishedYear to number
        const processedData = bookData.map(book => ({
          ...book,
          PublishedYear: parseInt(book.PublishedYear.toString()) || 0
        }));
        setBooks(processedData);
        setOriginalBooks([...processedData]);
        setModifiedCells([]);
        setCurrentPage(1);
        setSearchTerm('');
        setGenreFilter('');
        setYearFilter('');
        setSortColumn(null);
        setSortDirection('asc');
        setLoading(false);
      },
      error: (error) => {
        console.error('Error parsing CSV:', error);
        setLoading(false);
      }
    });
  }, []);

  // Handle cell edit
  const handleCellEdit = useCallback((rowIndex: number, column: string, value: string) => {
    const actualRowIndex = (currentPage - 1) * itemsPerPage + rowIndex;
    const originalValue = originalBooks[actualRowIndex]?.[column as keyof Book] || '';
    
    // Convert value to appropriate type
    let typedValue: string | number = value;
    if (column === 'PublishedYear') {
      typedValue = parseInt(value) || 0;
    }
    
    // Update the book data
    setBooks(prev => prev.map((book, index) => 
      index === actualRowIndex ? { ...book, [column]: typedValue } : book
    ));

    // Track modifications
    setModifiedCells(prev => {
      const existingIndex = prev.findIndex(
        cell => cell.rowIndex === actualRowIndex && cell.column === column
      );
      
      if (typedValue === originalValue) {
        // Remove from modifications if value matches original
        return prev.filter((_, index) => index !== existingIndex);
      }
      
      const newCell: ModifiedCell = {
        rowIndex: actualRowIndex,
        column,
        originalValue,
        newValue: typedValue
      };
      
      if (existingIndex >= 0) {
        return prev.map((cell, index) => index === existingIndex ? newCell : cell);
      } else {
        return [...prev, newCell];
      }
    });
  }, [currentPage, itemsPerPage, originalBooks]);

  // Check if cell is modified
  const isCellModified = useCallback((rowIndex: number, column: string) => {
    const actualRowIndex = (currentPage - 1) * itemsPerPage + rowIndex;
    return modifiedCells.some(
      cell => cell.rowIndex === actualRowIndex && cell.column === column
    );
  }, [currentPage, itemsPerPage, modifiedCells]);

  // Reset all edits
  const resetAllEdits = useCallback(() => {
    setBooks([...originalBooks]);
    setModifiedCells([]);
  }, [originalBooks]);

  // Export CSV
  const exportCSV = useCallback(() => {
    const csv = Papa.unparse(books);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'edited-books.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [books]);

  // Handle sort
  const handleSort = useCallback((column: keyof Book) => {
    if (sortColumn === column) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  }, [sortColumn]);

  // Handle cell click for editing
  const handleCellClick = useCallback((rowIndex: number, column: string) => {
    setEditingCell({row: rowIndex, column});
  }, []);

  // Handle input change
  const handleInputChange = useCallback((rowIndex: number, column: string, value: string) => {
    handleCellEdit(rowIndex, column, value);
  }, [handleCellEdit]);

  // Handle input blur
  const handleInputBlur = useCallback(() => {
    setEditingCell(null);
  }, []);

  // Handle input key down
  const handleInputKeyDown = useCallback((e: React.KeyboardEvent, rowIndex: number, column: string) => {
    if (e.key === 'Enter' || e.key === 'Escape') {
      setEditingCell(null);
    }
  }, []);

  return (
    <div className="app">
      <header className="app-header">
        <h1>📚 CSV Book Editor</h1>
        <p>Upload, edit, and manage your book collection</p>
      </header>

      <main className="app-main">
        {/* Upload Section */}
        <div className="upload-section">
          <div className="upload-area">
            <input
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              id="csv-upload"
              style={{ display: 'none' }}
            />
            <label htmlFor="csv-upload" className="upload-label">
              <Upload size={48} />
              <span>Click to upload CSV or drag and drop</span>
              <small>Supports CSV files with Title, Author, Genre, PublishedYear, ISBN columns</small>
            </label>
          </div>
        </div>

        {/* Controls */}
        {books.length > 0 && (
          <div className="controls-section">
            <div className="search-filters">
              <div className="search-box" style={{ color: 'black' }}>
                <Search size={20} />
                <input
                  style={{ color: 'black' }}
                  type="text"
                  placeholder="Search books..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              
              <select
                style={{ color: 'black' }}
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                className="filter-select"
              >
                <option value="">All Genres</option>
                {genres.map(genre => (
                  <option key={genre} value={genre}>{genre}</option>
                ))}
              </select>
              
              <select
                style={{ color: 'black' }}
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="filter-select"
              >
                <option value="">All Years</option>
                {years.map(year => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </div>

            <div className="action-buttons">
              <button
                onClick={resetAllEdits}
                disabled={modifiedCells.length === 0}
                className="btn btn-secondary"
              >
                <RotateCcw size={16} />
                Reset All Edits ({modifiedCells.length})
              </button>
              
              <button
                onClick={exportCSV}
                className="btn btn-primary"
              >
                <Download size={16} />
                Export CSV
              </button>
            </div>
          </div>
        )}

        {/* Data Table */}
        {loading ? (
          <div className="loading">
            <Loader2 size={32} className="spinner" />
            <p>Loading CSV data...</p>
          </div>
        ) : books.length > 0 ? (
          <div className="table-container">
            <div className="table-header">
              <h3>Book Collection ({filteredAndSortedBooks.length} books)</h3>
              <div className="pagination-info">
                Showing {((currentPage - 1) * itemsPerPage) + 1} to {Math.min(currentPage * itemsPerPage, filteredAndSortedBooks.length)} of {filteredAndSortedBooks.length} books
              </div>
            </div>
            
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    {['Title', 'Author', 'Genre', 'PublishedYear', 'ISBN'].map(column => (
                      <th key={column}>
                        <button
                          onClick={() => handleSort(column as keyof Book)}
                          className="sort-button"
                        >
                          {column}
                          {sortColumn === column && (
                            <span className="sort-indicator">
                              {sortDirection === 'asc' ? '↑' : '↓'}
                            </span>
                          )}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedBooks.map((book, rowIndex) => (
                    <tr key={`${book.ISBN}-${rowIndex}`}>
                      {Object.entries(book).map(([column, value]) => (
                        <td
                          key={column}
                          className={`editable-cell ${isCellModified(rowIndex, column) ? 'modified' : ''}`}
                          onClick={() => handleCellClick(rowIndex, column)}
                        >
                          {editingCell?.row === rowIndex && editingCell?.column === column ? (
                            <input
                              style={{ color: 'black' }}
                              type={column === 'PublishedYear' ? 'number' : 'text'}
                              value={value}
                              onChange={(e) => handleInputChange(rowIndex, column, e.target.value)}
                              onBlur={handleInputBlur}
                              onKeyDown={(e) => handleInputKeyDown(e, rowIndex, column)}
                              autoFocus
                              className="cell-input"
                            />
                          ) : (
                            <span className="cell-value">{value}</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pagination">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="btn btn-secondary"
                >
                  Previous
                </button>
                
                <span className="page-info">
                  Page {currentPage} of {totalPages}
                </span>
                
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="btn btn-secondary"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state">
            <h3>No data loaded</h3>
            <p>Upload a CSV file to get started</p>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
