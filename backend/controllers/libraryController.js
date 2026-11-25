const mongoose = require('mongoose');
const crypto = require('crypto');
const Book = require('../models/Book');
const BookTransaction = require('../models/BookTransaction');
const Fee = require('../models/Fee');
const User = require('../models/User');
const logger = require('../utils/logger');

// Helper: Generate secure QR token for a physical copy
const generateCopyQRToken = (tenantId, bookId, copyNumber) => {
  const secret = process.env.JWT_SECRET || 'attendease_library_secret';
  const data = `${tenantId}:${bookId}:${copyNumber}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest('hex').substring(0, 12);
  return `AE-LIB-${copyNumber}-${sig}`;
};

// 1. ISBN Auto-Enrichment Lookup via OpenLibrary
exports.lookupISBN = async (req, res) => {
  try {
    const rawIsbn = (req.query.isbn || req.params.isbn || '').replace(/[^0-9X]/gi, '');
    if (!rawIsbn || (rawIsbn.length !== 10 && rawIsbn.length !== 13)) {
      return res.status(400).json({ success: false, message: 'Valid 10 or 13-digit ISBN required' });
    }

    const openLibUrl = `https://openlibrary.org/api/books?bibkeys=ISBN:${rawIsbn}&format=json&jscmd=data`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(openLibUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const bookKey = `ISBN:${rawIsbn}`;
        const info = data[bookKey];

        if (info) {
          const authors = (info.authors || []).map((a) => a.name).join(', ') || 'Unknown Author';
          const title = info.title || '';
          const publisher = (info.publishers || []).map((p) => p.name).join(', ') || '';
          const publishDate = info.publish_date || '';
          const numberOfPages = info.number_of_pages || null;
          const coverUrl = info.cover?.large || info.cover?.medium || info.cover?.small || '';
          const subjects = (info.subjects || []).slice(0, 5).map((s) => s.name).join(', ');

          return res.json({
            success: true,
            found: true,
            book: {
              isbn: rawIsbn,
              title,
              author: authors,
              publisher,
              edition: publishDate,
              coverImageUrl: coverUrl,
              category: subjects || 'General',
              numberOfPages,
            },
          });
        }
      }
    } catch (fetchErr) {
      clearTimeout(timeout);
      logger.error('ISBN fetch network error:', { error: fetchErr.message });
    }

    return res.json({
      success: true,
      found: false,
      message: 'No metadata found for this ISBN in OpenLibrary. You can enter details manually.',
      book: { isbn: rawIsbn },
    });
  } catch (err) {
    logger.error('lookupISBN controller error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Internal server error looking up ISBN' });
  }
};

// 2. Get Catalog Books with pagination & search
exports.getBooks = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = { tenantId, isActive: true };

    if (req.query.category && req.query.category !== 'all') {
      query.category = req.query.category;
    }

    const search = (req.query.search || req.query.q || '').trim();
    if (search) {
      const searchRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: searchRegex }, { author: searchRegex }, { isbn: searchRegex }, { publisher: searchRegex }];
    }

    const [total, books] = await Promise.all([
      Book.countDocuments(query),
      Book.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return res.json({
      success: true,
      books,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    logger.error('getBooks error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch library books' });
  }
};

// 3. Create Book & Generate QR Copy Tokens
exports.createBook = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { isbn, title, author, publisher, edition, category, coverImageUrl, totalCopies = 1, shelfLocation } = req.body;

    if (!title || !author) {
      return res.status(400).json({ success: false, message: 'Title and author are required' });
    }

    const copiesCount = Math.max(1, parseInt(totalCopies, 10) || 1);
    const bookId = new Book()._id;

    const copies = [];
    for (let i = 1; i <= copiesCount; i++) {
      copies.push({
        copyNumber: i,
        qrCodeToken: generateCopyQRToken(tenantId, bookId, i),
        status: 'available',
        currentTransactionId: null,
      });
    }

    const book = new Book({
      _id: bookId,
      tenantId,
      isbn: (isbn || '').trim(),
      title: title.trim(),
      author: author.trim(),
      publisher: (publisher || '').trim(),
      edition: (edition || '').trim(),
      category: (category || 'General').trim(),
      coverImageUrl: (coverImageUrl || '').trim(),
      totalCopies: copiesCount,
      availableCopies: copiesCount,
      shelfLocation: shelfLocation || { floor: '1', rack: 'A', shelf: '1' },
      copies,
      isActive: true,
    });

    await book.save();

    return res.status(201).json({
      success: true,
      message: `Book "${book.title}" added successfully with ${copiesCount} QR copy token(s)`,
      book,
    });
  } catch (err) {
    logger.error('createBook error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to create library book' });
  }
};

// 4. Update Book Details
exports.updateBook = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { title, author, publisher, edition, category, coverImageUrl, shelfLocation } = req.body;

    const book = await Book.findOne({ _id: id, tenantId });
    if (!book) {
      return res.status(404).json({ success: false, message: 'Book not found' });
    }

    if (title) book.title = title.trim();
    if (author) book.author = author.trim();
    if (publisher !== undefined) book.publisher = publisher.trim();
    if (edition !== undefined) book.edition = edition.trim();
    if (category) book.category = category.trim();
    if (coverImageUrl !== undefined) book.coverImageUrl = coverImageUrl.trim();
    if (shelfLocation) book.shelfLocation = shelfLocation;

    await book.save();
    return res.json({ success: true, message: 'Book updated successfully', book });
  } catch (err) {
    logger.error('updateBook error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to update book' });
  }
};

// 5. Delete or Deactivate Book
exports.deleteBook = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;

    const book = await Book.findOne({ _id: id, tenantId });
    if (!book) {
      return res.status(404).json({ success: false, message: 'Book not found' });
    }

    // Check if any copy is currently issued
    const issuedCopies = book.copies.filter((c) => c.status === 'issued');
    if (issuedCopies.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete book: ${issuedCopies.length} copy(ies) are currently issued out. Please have them returned first.`,
      });
    }

    book.isActive = false;
    await book.save();

    return res.json({ success: true, message: 'Book deleted from catalog successfully' });
  } catch (err) {
    logger.error('deleteBook error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to delete book' });
  }
};

// 6. Fast QR Issue Book
exports.issueBookQR = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { qrToken, bookId, copyNumber, studentId, rollNo, loanDays = 14 } = req.body;

    // Resolve target borrower (student or teacher)
    let targetUser = null;
    if (studentId) {
      targetUser = await User.findOne({ _id: studentId, tenantId, isActive: { $ne: false } });
    } else if (rollNo) {
      targetUser = await User.findOne({
        tenantId,
        $or: [{ rollNo: rollNo.trim() }, { enrollmentNumber: rollNo.trim() }],
        isActive: { $ne: false },
      });
    }

    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'Borrower student not found. Please provide valid roll number or student ID.' });
    }

    // Limit check: maximum 4 active books per student
    const activeBorrows = await BookTransaction.countDocuments({
      tenantId,
      userId: targetUser._id,
      status: { $in: ['issued', 'overdue'] },
    });

    const maxAllowed = targetUser.role === 'teacher' ? 10 : 4;
    if (activeBorrows >= maxAllowed) {
      return res.status(400).json({
        success: false,
        message: `Borrowing limit reached: ${targetUser.name} already holds ${activeBorrows} active book(s) (Maximum allowed: ${maxAllowed}).`,
      });
    }

    // Find the book & specific copy
    let book = null;
    let selectedCopy = null;

    if (qrToken) {
      book = await Book.findOne({ tenantId, 'copies.qrCodeToken': qrToken.trim(), isActive: true });
      if (book) {
        selectedCopy = book.copies.find((c) => c.qrCodeToken === qrToken.trim());
      }
    } else if (bookId) {
      book = await Book.findOne({ _id: bookId, tenantId, isActive: true });
      if (book) {
        selectedCopy = copyNumber ? book.copies.find((c) => c.copyNumber === parseInt(copyNumber, 10)) : book.copies.find((c) => c.status === 'available');
      }
    }

    if (!book || !selectedCopy) {
      return res.status(404).json({ success: false, message: 'Valid book or copy not found' });
    }

    if (selectedCopy.status !== 'available') {
      return res.status(400).json({
        success: false,
        message: `Copy #${selectedCopy.copyNumber} is currently ${selectedCopy.status} and cannot be issued.`,
      });
    }

    const validDays = Math.max(1, Math.min(60, parseInt(loanDays, 10) || 14));
    const now = new Date();
    const dueDate = new Date(now.getTime() + validDays * 24 * 60 * 60 * 1000);

    const transaction = new BookTransaction({
      tenantId,
      bookId: book._id,
      copyNumber: selectedCopy.copyNumber,
      userId: targetUser._id,
      issuedBy: req.user._id,
      issueDate: now,
      dueDate,
      status: 'issued',
      fineRatePerDay: 5,
    });

    await transaction.save();

    // Atomically update book copy
    selectedCopy.status = 'issued';
    selectedCopy.currentTransactionId = transaction._id;
    book.availableCopies = Math.max(0, book.availableCopies - 1);
    await book.save();

    return res.status(201).json({
      success: true,
      message: `Issued "${book.title}" (Copy #${selectedCopy.copyNumber}) to ${targetUser.name}. Due on ${dueDate.toLocaleDateString()}.`,
      transaction,
      bookTitle: book.title,
      borrowerName: targetUser.name,
      dueDate,
    });
  } catch (err) {
    logger.error('issueBookQR error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to issue book' });
  }
};

// 7. Fast QR Return Book & Auto-Fines Ledger
exports.returnBookQR = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { qrToken, transactionId, bookId, copyNumber, condition = 'good', notes } = req.body;

    let transaction = null;

    if (transactionId) {
      transaction = await BookTransaction.findOne({ _id: transactionId, tenantId, status: { $in: ['issued', 'overdue'] } });
    } else if (qrToken) {
      const book = await Book.findOne({ tenantId, 'copies.qrCodeToken': qrToken.trim() });
      if (book) {
        const copy = book.copies.find((c) => c.qrCodeToken === qrToken.trim());
        if (copy && copy.currentTransactionId) {
          transaction = await BookTransaction.findOne({ _id: copy.currentTransactionId, tenantId });
        }
      }
    } else if (bookId && copyNumber) {
      transaction = await BookTransaction.findOne({
        tenantId,
        bookId,
        copyNumber: parseInt(copyNumber, 10),
        status: { $in: ['issued', 'overdue'] },
      }).sort({ createdAt: -1 });
    }

    if (!transaction) {
      return res.status(404).json({ success: false, message: 'No active issued transaction found for this book copy.' });
    }

    const now = new Date();
    const isOverdue = now > transaction.dueDate;
    let fineAmount = 0;
    let feeDoc = null;

    if (isOverdue) {
      const diffMs = now.getTime() - transaction.dueDate.getTime();
      const overdueDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      fineAmount = overdueDays * (transaction.fineRatePerDay || 5);
      transaction.calculatedFine = fineAmount;

      // Auto-post to student Fee record
      try {
        const student = await User.findById(transaction.userId).select('courseId section branch semester').lean();
        const book = await Book.findById(transaction.bookId).select('title').lean();

        feeDoc = await Fee.create({
          tenantId,
          studentId: transaction.userId,
          courseId: student?.courseId || null,
          section: student?.section || null,
          branch: student?.branch || null,
          semester: student?.semester || null,
          feeType: 'library',
          amount: fineAmount,
          dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000), // 7 days grace to pay library fine
          description: `Library Overdue Fine: "${book?.title || 'Book'}" (Copy #${transaction.copyNumber}, ${overdueDays} day(s) late)`,
          status: 'pending',
          createdBy: req.user._id,
        });

        transaction.feeRecordId = feeDoc._id;
      } catch (feeErr) {
        logger.error('Failed to auto-create Fee record for library fine:', { error: feeErr.message });
      }
    }

    const { fineCollectedNow, waiveFine } = req.body;
    let feeStatus = 'pending';
    let paidAt = null;
    let paymentMethod = null;

    if (fineCollectedNow) {
      feeStatus = 'paid';
      paidAt = now;
      paymentMethod = 'cash';
      transaction.finePaid = true;
    } else if (waiveFine) {
      feeStatus = 'waived';
      transaction.finePaid = true;
    }

    if (feeDoc) {
      feeDoc.status = feeStatus;
      if (paidAt) feeDoc.paidAt = paidAt;
      if (paymentMethod) feeDoc.paymentMethod = paymentMethod;
      await feeDoc.save();
    }

    transaction.status = 'returned';
    transaction.returnDate = now;
    transaction.returnedTo = req.user._id;
    transaction.returnCondition = condition;
    if (notes) transaction.notes = notes;
    await transaction.save();

    // Mark book copy available / maintenance / lost
    const book = await Book.findById(transaction.bookId);
    if (book) {
      const copy = book.copies.find((c) => c.copyNumber === transaction.copyNumber);
      if (copy) {
        copy.status = condition === 'damaged' ? 'maintenance' : condition === 'lost' ? 'lost' : 'available';
        copy.currentTransactionId = null;
      }
      book.availableCopies = book.copies.filter((c) => c.status === 'available').length;
      await book.save();
    }

    const fineMessage = fineAmount > 0
      ? ` Overdue fine of ₹${fineAmount} generated and charged to student's account.`
      : ' Returned on time with zero fine.';

    return res.json({
      success: true,
      message: `Book returned successfully.${fineMessage}`,
      fineAmount,
      isOverdue,
      feeId: feeDoc?._id || null,
    });
  } catch (err) {
    logger.error('returnBookQR error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to process book return' });
  }
};

// 8. Student Portal: Get My Borrowed Books
exports.getStudentBorrowedBooks = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const userId = req.user._id;

    const transactions = await BookTransaction.find({
      tenantId,
      userId,
      status: { $in: ['issued', 'overdue'] },
    })
      .populate('bookId', 'title author coverImageUrl isbn shelfLocation copies')
      .sort({ dueDate: 1 })
      .lean();

    const now = Date.now();
    const enriched = transactions.map((t) => {
      const isOverdue = now > new Date(t.dueDate).getTime();
      const diffMs = Math.abs(new Date(t.dueDate).getTime() - now);
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      return {
        ...t,
        isOverdue,
        daysRemaining: isOverdue ? 0 : days,
        daysOverdue: isOverdue ? days : 0,
        estimatedFine: isOverdue ? days * (t.fineRatePerDay || 5) : 0,
      };
    });

    return res.json({ success: true, borrowedBooks: enriched });
  } catch (err) {
    logger.error('getStudentBorrowedBooks error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch borrowed books' });
  }
};

// 9. Library Operational Analytics
exports.getLibraryStats = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;

    let tenantMatch = tenantId;
    try {
      tenantMatch = { $in: [tenantId, new mongoose.Types.ObjectId(String(tenantId))] };
    } catch {
      tenantMatch = tenantId;
    }

    const [totalBooks, totalCopiesAgg, activeIssued, activeOverdue] = await Promise.all([
      Book.countDocuments({ tenantId, isActive: true }),
      Book.aggregate([
        { $match: { tenantId: tenantMatch, isActive: true } },
        { $group: { _id: null, totalCopies: { $sum: '$totalCopies' }, availableCopies: { $sum: '$availableCopies' } } },
      ]),
      BookTransaction.countDocuments({ tenantId, status: 'issued' }),
      BookTransaction.countDocuments({ tenantId, status: 'overdue' }),
    ]);

    let totalCopies = totalCopiesAgg[0]?.totalCopies || 0;
    let availableCopies = totalCopiesAgg[0]?.availableCopies || 0;

    // Safety fallback: if aggregation returned 0 but books exist, compute sum directly
    if (totalCopies === 0 && totalBooks > 0) {
      const activeBooks = await Book.find({ tenantId, isActive: true }).select('totalCopies availableCopies copies').lean();
      totalCopies = activeBooks.reduce((sum, b) => sum + (b.totalCopies || b.copies?.length || 1), 0);
      availableCopies = activeBooks.reduce((sum, b) => sum + (b.availableCopies !== undefined ? b.availableCopies : (b.totalCopies || 1)), 0);
    }

    return res.json({
      success: true,
      stats: {
        totalBooks,
        totalCopies,
        availableCopies,
        activeIssued,
        activeOverdue,
      },
    });
  } catch (err) {
    logger.error('getLibraryStats error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to fetch library stats' });
  }
};


// 10. Search OpenLibrary by Title or Keyword
exports.searchOpenLibraryTitle = async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Search query must be at least 2 characters' });
    }

    const searchUrl = 'https://openlibrary.org/search.json?q=' + encodeURIComponent(q.trim()) + '&limit=6';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(searchUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        const results = (data.docs || []).map((doc) => {
          const isbns = (doc.isbn || []).filter((i) => i.length === 10 || i.length === 13);
          return {
            title: doc.title,
            author: (doc.author_name || []).slice(0, 2).join(', ') || 'Unknown Author',
            firstPublishYear: doc.first_publish_year || null,
            isbn: isbns[0] || '',
            publisher: (doc.publisher || [])[0] || '',
            coverUrl: doc.cover_i ? 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-M.jpg' : '',
          };
        });

        return res.json({ success: true, results });
      }
    } catch (fetchErr) {
      clearTimeout(timeout);
    }

    return res.json({ success: true, results: [] });
  } catch (err) {
    logger.error('searchOpenLibraryTitle error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to search OpenLibrary' });
  }
};

// 11. Bulk Import Books with Smart Copy Increment & Merging
exports.bulkCreateBooks = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const rawList = Array.isArray(req.body.books) ? req.body.books : (Array.isArray(req.body) ? req.body : []);

    if (!rawList.length) {
      return res.status(400).json({ success: false, message: 'No book records provided for bulk import' });
    }

    let newBooksCount = 0;
    let updatedBooksCount = 0;
    let copiesAddedCount = 0;
    const errors = [];

    for (let i = 0; i < rawList.length; i++) {
      const row = rawList[i];
      const title = (row.title || row.Title || '').trim();
      const author = (row.author || row.Author || 'Unknown Author').trim();
      const rawIsbn = (row.isbn || row.ISBN || '').toString().replace(/[^0-9X]/gi, '');
      const category = (row.category || row.Category || 'General').trim();
      const shelfLocation = (row.shelfLocation || row.ShelfLocation || 'Main Stacks').trim();
      const publisher = (row.publisher || row.Publisher || '').trim();
      const publishYear = parseInt(row.publishYear || row.PublishYear || row.year, 10) || null;
      const copiesToAdd = Math.max(1, parseInt(row.totalCopies || row.copies || 1, 10));

      if (!title) {
        errors.push({ row: i + 1, message: 'Title is required' });
        continue;
      }

      // Check if book with this ISBN already exists in this tenant
      let book = null;
      if (rawIsbn) {
        book = await Book.findOne({ tenantId, isbn: rawIsbn, isActive: true });
      }

      if (book) {
        // Smart Increment & Merge: Append copies
        const currentCopies = book.totalCopies || book.copies.length;
        for (let c = 0; c < copiesToAdd; c++) {
          const copyNum = currentCopies + c + 1;
          book.copies.push({
            copyNumber: copyNum,
            qrCodeToken: generateCopyQRToken(tenantId, book._id, copyNum),
            status: 'available',
            shelfLocation: shelfLocation || book.shelfLocation,
          });
        }
        book.totalCopies += copiesToAdd;
        book.availableCopies += copiesToAdd;
        if (shelfLocation) book.shelfLocation = shelfLocation;
        await book.save();
        updatedBooksCount++;
        copiesAddedCount += copiesToAdd;
      } else {
        // Create new book
        const newBookId = new (require('mongoose').Types.ObjectId)();
        const initialCopies = [];
        for (let c = 0; c < copiesToAdd; c++) {
          const copyNum = c + 1;
          initialCopies.push({
            copyNumber: copyNum,
            qrCodeToken: generateCopyQRToken(tenantId, newBookId, copyNum),
            status: 'available',
            shelfLocation,
          });
        }

        const newBook = new Book({
          _id: newBookId,
          tenantId,
          title,
          author,
          isbn: rawIsbn || ('AE-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
          category,
          shelfLocation,
          publisher,
          publishYear,
          totalCopies: copiesToAdd,
          availableCopies: copiesToAdd,
          copies: initialCopies,
          createdBy: req.user._id,
        });

        await newBook.save();
        newBooksCount++;
        copiesAddedCount += copiesToAdd;
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Bulk catalog import completed successfully',
      summary: {
        totalRowsProcessed: rawList.length,
        newBooksCreated: newBooksCount,
        existingBooksMerged: updatedBooksCount,
        totalCopiesAdded: copiesAddedCount,
        errors,
      },
    });
  } catch (err) {
    logger.error('bulkCreateBooks error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to bulk import books', error: err.message });
  }
};

// 12. Admin / Staff: Get Active Loans & Borrowers Ledger
exports.getLibraryLoans = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { status = 'all', search = '', page = 1, limit = 50 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const query = { tenantId };

    if (status && status !== 'all') {
      if (status === 'active') {
        query.status = { $in: ['issued', 'overdue'] };
      } else {
        query.status = status;
      }
    }

    if (search && search.trim()) {
      const searchRegex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const [matchedUsers, matchedBooks] = await Promise.all([
        User.find({
          tenantId,
          $or: [
            { name: searchRegex },
            { rollNo: searchRegex },
            { enrollmentNumber: searchRegex },
            { email: searchRegex },
          ],
        }).select('_id'),
        Book.find({
          tenantId,
          $or: [{ title: searchRegex }, { author: searchRegex }, { isbn: searchRegex }],
        }).select('_id'),
      ]);

      query.$or = [
        { userId: { $in: matchedUsers.map((u) => u._id) } },
        { bookId: { $in: matchedBooks.map((b) => b._id) } },
      ];
    }

    const [total, transactions] = await Promise.all([
      BookTransaction.countDocuments(query),
      BookTransaction.find(query)
        .populate('bookId', 'title author coverImageUrl isbn shelfLocation copies')
        .populate('userId', 'name rollNo enrollmentNumber email section branch semester phone avatar role')
        .populate('issuedBy', 'name email')
        .populate('returnedTo', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
    ]);

    const now = Date.now();
    const enriched = transactions.map((t) => {
      const isOverdue = t.status === 'overdue' || (t.status === 'issued' && now > new Date(t.dueDate).getTime());
      const diffMs = Math.abs(new Date(t.dueDate).getTime() - now);
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      const copyDoc = t.bookId?.copies?.find((c) => c.copyNumber === t.copyNumber);
      const qrCodeToken = copyDoc?.qrCodeToken || ('AE-LIB-' + t.copyNumber);

      return {
        ...t,
        isOverdue,
        qrCodeToken,
        status: isOverdue && t.status === 'issued' ? 'overdue' : t.status,
        daysRemaining: isOverdue ? 0 : days,
        daysOverdue: isOverdue ? days : 0,
        estimatedFine: isOverdue ? days * (t.fineRatePerDay || 5) : (t.calculatedFine || 0),
      };
    });

    return res.json({
      success: true,
      loans: enriched,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    logger.error('getLibraryLoans error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve library loans' });
  }
};

// 13. Staff / Librarian: Live Borrower Student Lookup
exports.lookupBorrower = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { q } = req.query;

    if (!q || q.trim().length < 2) {
      return res.status(400).json({ success: false, message: 'Search query must be at least 2 characters' });
    }

    const searchRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const users = await User.find({
      tenantId,
      role: { $in: ['student', 'teacher'] },
      isActive: { $ne: false },
      $or: [
        { rollNo: searchRegex },
        { enrollmentNumber: searchRegex },
        { name: searchRegex },
        { email: searchRegex },
        { personalEmail: searchRegex },
        { collegeEmail: searchRegex },
      ],
    })
      .select('name rollNo enrollmentNumber email section branch semester role avatar')
      .limit(10)
      .lean();

    const enriched = await Promise.all(
      users.map(async (u) => {
        const activeBorrows = await BookTransaction.countDocuments({
          tenantId,
          userId: u._id,
          status: { $in: ['issued', 'overdue'] },
        });
        const maxLimit = u.role === 'teacher' ? 10 : 4;
        return {
          ...u,
          activeBorrows,
          maxLimit,
          canBorrow: activeBorrows < maxLimit,
        };
      })
    );

    return res.json({ success: true, users: enriched });
  } catch (err) {
    logger.error('lookupBorrower error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to lookup borrower' });
  }
};

// 14. Add Physical Copies to an existing book
exports.addBookCopies = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const { id } = req.params;
    const { count = 1, shelfLocation } = req.body;

    const copiesToAdd = Math.max(1, parseInt(count, 10) || 1);
    const book = await Book.findOne({ _id: id, tenantId, isActive: true });
    if (!book) {
      return res.status(404).json({ success: false, message: 'Book not found' });
    }

    const currentTotal = book.copies?.length || 0;
    const newCopies = [];
    for (let i = 1; i <= copiesToAdd; i++) {
      const copyNum = currentTotal + i;
      const copyObj = {
        copyNumber: copyNum,
        qrCodeToken: generateCopyQRToken(tenantId, book._id, copyNum),
        status: 'available',
        currentTransactionId: null,
      };
      book.copies.push(copyObj);
      newCopies.push(copyObj);
    }

    book.totalCopies = (book.totalCopies || 0) + copiesToAdd;
    book.availableCopies = (book.availableCopies || 0) + copiesToAdd;
    if (shelfLocation) book.shelfLocation = shelfLocation;

    await book.save();

    return res.json({
      success: true,
      message: 'Added ' + copiesToAdd + ' new physical copy(ies) with QR tokens to "' + book.title + '".',
      book,
      newCopies,
    });
  } catch (err) {
    logger.error('addBookCopies error:', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to add book copies' });
  }
};
