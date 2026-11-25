const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { featureGuard } = require('../middleware/featureGuard');
const {
  lookupISBN,
  searchOpenLibraryTitle,
  getBooks,
  createBook,
  bulkCreateBooks,
  updateBook,
  deleteBook,
  issueBookQR,
  returnBookQR,
  getStudentBorrowedBooks,
  getLibraryStats,
  getLibraryLoans,
  lookupBorrower,
  addBookCopies,
} = require('../controllers/libraryController');

// All library routes require authentication and library_management plan feature
router.use(authenticateToken);
router.use(featureGuard('library_management'));

// Catalog & Queries
router.get('/books', getBooks);
router.get('/lookup-isbn', lookupISBN);
router.get('/search-title', searchOpenLibraryTitle);
router.get('/stats', getLibraryStats);
router.get('/my-borrowed', getStudentBorrowedBooks);
router.get('/loans', getLibraryLoans);
router.get('/lookup-borrower', lookupBorrower);

// Catalog Mutations & Bulk Import
router.post('/books', createBook);
router.post('/bulk', bulkCreateBooks);
router.put('/books/:id', updateBook);
router.post('/books/:id/copies', addBookCopies);
router.delete('/books/:id', deleteBook);

// High-speed QR Operations
router.post('/issue-qr', issueBookQR);
router.post('/return-qr', returnBookQR);

module.exports = router;
