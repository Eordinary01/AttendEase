import React, { useState, useEffect, useCallback } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  BookOpen,
  Plus,
  Search,
  QrCode,
  RotateCcw,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Trash2,
  Loader2,
  Upload,
  FileSpreadsheet,
  BookMarked,
  Check,
  Users,
  Printer,
  Eye,
  DollarSign,
  Calendar,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input from '../common/ui/Input';
import BulkImportModal from '../common/ui/BulkImportModal';
import DraftRestoredBanner from '../common/ui/DraftRestoredBanner';
import useFormDraft from '../../utils/useFormDraft';
import { useToast } from '../../contexts/ToastContext';

export default function LibraryManager() {
  const { success: toastSuccess, error: toastError } = useToast();

  const confirm = useConfirm();
  const [books, setBooks] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);
  const [isTitleSearchModalOpen, setIsTitleSearchModalOpen] = useState(false);
  const [titleSearchQuery, setTitleSearchQuery] = useState('');
  const [titleSearchResults, setTitleSearchResults] = useState([]);
  const [titleSearching, setTitleSearching] = useState(false);

  const [actionLoading, setActionLoading] = useState(false);
  const [isbnSearching, setIsbnSearching] = useState(false);

  // Form states
  const [addForm, setAddForm] = useState({
    isbn: '',
    title: '',
    author: '',
    publisher: '',
    edition: '',
    category: 'Computer Science',
    totalCopies: 3,
    floor: '1',
    rack: 'B',
    shelf: '2',
    coverImageUrl: '',
  });

  const {
    hasDraft: hasAddBookDraft,
    draftRestoredTime: addBookDraftTime,
    discardDraft: discardAddBookDraft,
    clearOnSubmit: clearAddBookDraftOnSubmit,
  } = useFormDraft(
    'library_add_book_draft',
    addForm,
    setAddForm,
    isAddModalOpen,
    false,
    (d) => Boolean(d?.title?.trim() || d?.author?.trim() || d?.isbn?.trim())
  );

  const [issueForm, setIssueForm] = useState({
    bookId: '',
    qrToken: '',
    rollNo: '',
    loanDays: 14,
  });

  const [returnForm, setReturnForm] = useState({
    qrToken: '',
    condition: 'good',
    notes: '',
  });

  const [selectedBookForIssue, setSelectedBookForIssue] = useState(null);

  // Tab State: "catalog" | "loans"
  const [activeTab, setActiveTab] = useState("catalog");

  // Loans State
  const [loans, setLoans] = useState([]);
  const [loansLoading, setLoansLoading] = useState(false);
  const [loansFilter, setLoansFilter] = useState("all"); // "all" | "active" | "overdue" | "returned"
  const [loansSearch, setLoansSearch] = useState("");

  // Inspect Copies & Printable QR Modal
  const [selectedBookForCopies, setSelectedBookForCopies] = useState(null);
  const [copiesToAddCount, setCopiesToAddCount] = useState(1);
  const [addingCopiesLoading, setAddingCopiesLoading] = useState(false);

  // Live Borrower Lookup in Issue Modal
  const [borrowerSearchQuery, setBorrowerSearchQuery] = useState("");
  const [matchedBorrowers, setMatchedBorrowers] = useState([]);
  const [searchingBorrowers, setSearchingBorrowers] = useState(false);
  const [selectedBorrower, setSelectedBorrower] = useState(null);

  // Fine payment toggle in Return Modal
  const [fineCollectedNow, setFineCollectedNow] = useState(false);
  const [waiveFine, setWaiveFine] = useState(false);

  const fetchLoans = useCallback(async () => {
    try {
      setLoansLoading(true);
      const res = await api.get(`/library/loans?status=${loansFilter}&search=${encodeURIComponent(loansSearch)}`);
      if (res.data?.success) {
        setLoans(res.data.loans || []);
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to load library loans");
    } finally {
      setLoansLoading(false);
    }
  }, [loansFilter, loansSearch, toastError]);

  useEffect(() => {
    if (activeTab === "loans") {
      fetchLoans();
    }
  }, [activeTab, fetchLoans]);

  const handleBorrowerSearch = async (val) => {
    setBorrowerSearchQuery(val);
    setIssueForm((prev) => ({ ...prev, rollNo: val }));
    if (!val || val.trim().length < 2) {
      setMatchedBorrowers([]);
      return;
    }
    try {
      setSearchingBorrowers(true);
      const res = await api.get(`/library/lookup-borrower?q=${encodeURIComponent(val.trim())}`);
      if (res.data?.success) {
        setMatchedBorrowers(res.data.users || []);
      }
    } catch {
      setMatchedBorrowers([]);
    } finally {
      setSearchingBorrowers(false);
    }
  };

  const handleSelectBorrower = (user) => {
    setSelectedBorrower(user);
    setIssueForm((prev) => ({ ...prev, rollNo: user.rollNo || user.enrollmentNumber || user.email }));
    setMatchedBorrowers([]);
  };

  const handleAddCopies = async (e) => {
    e.preventDefault();
    if (!selectedBookForCopies) return;
    try {
      setAddingCopiesLoading(true);
      const res = await api.post(`/library/books/${selectedBookForCopies._id}/copies`, {
        count: copiesToAddCount,
      });
      if (res.data?.success) {
        toastSuccess(res.data.message || "Copies added successfully!");
        setSelectedBookForCopies(res.data.book);
        fetchCatalog();
      }
    } catch (err) {
      toastError(err.response?.data?.message || "Failed to add copies");
    } finally {
      setAddingCopiesLoading(false);
    }
  };

  const handlePrintLabels = () => {
    window.print();
  };

  const fetchCatalog = useCallback(async () => {
    try {
      setLoading(true);
      const [booksRes, statsRes] = await Promise.all([
        api.get(`/library/books?search=${encodeURIComponent(search)}&category=${selectedCategory}`),
        api.get('/library/stats'),
      ]);

      if (booksRes.data?.success) setBooks(booksRes.data.books || []);
      if (statsRes.data?.success) setStats(statsRes.data.stats || null);
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load library catalog');
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategory, toastError]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Smart ISBN Auto-Enrichment
  const handleIsbnLookup = async () => {
    const clean = addForm.isbn.replace(/[^0-9X]/gi, '');
    if (!clean || (clean.length !== 10 && clean.length !== 13)) {
      toastError('Please enter a valid 10 or 13-digit ISBN (e.g. 9780132350884) to auto-fill book details, or use "Search by Title" below.');
      return;
    }

    try {
      setIsbnSearching(true);
      const res = await api.get(`/library/lookup-isbn?isbn=${clean}`);
      if (res.data?.success && res.data.found) {
        const b = res.data.book;
        setAddForm((prev) => ({
          ...prev,
          title: b.title || prev.title,
          author: b.author || prev.author,
          publisher: b.publisher || prev.publisher,
          edition: b.edition || prev.edition,
          category: b.category || prev.category,
          coverImageUrl: b.coverImageUrl || prev.coverImageUrl,
        }));
        toastSuccess('Book details auto-populated from OpenLibrary!');
      } else {
        toastError(res.data?.message || 'No automatic metadata found. You can enter details manually.');
      }
    } catch {
      toastError('Failed to lookup ISBN metadata');
    } finally {
      setIsbnSearching(false);
    }
  };

  // Search OpenLibrary by Title or Keyword
  const handleSearchTitle = async (e) => {
    e?.preventDefault();
    if (!titleSearchQuery.trim() || titleSearchQuery.trim().length < 2) {
      toastError('Please enter at least 2 characters to search');
      return;
    }

    try {
      setTitleSearching(true);
      const res = await api.get(`/library/search-title?q=${encodeURIComponent(titleSearchQuery.trim())}`);
      if (res.data?.success) {
        setTitleSearchResults(res.data.results || []);
        if (res.data.results?.length === 0) {
          toastError('No books found for this title. Try another search term.');
        }
      }
    } catch {
      toastError('Failed to search book titles');
    } finally {
      setTitleSearching(false);
    }
  };

  const handleSelectTitleResult = (b) => {
    setAddForm((prev) => ({
      ...prev,
      title: b.title || prev.title,
      author: b.author || prev.author,
      isbn: b.isbn || prev.isbn,
      publisher: b.publisher || prev.publisher,
      edition: b.firstPublishYear ? String(b.firstPublishYear) : prev.edition,
      coverImageUrl: b.coverUrl || prev.coverImageUrl,
    }));
    setIsTitleSearchModalOpen(false);
    toastSuccess(`Selected "${b.title}" - auto-filled into form!`);
  };

  const handleCreateBook = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const payload = {
        ...addForm,
        shelfLocation: {
          floor: addForm.floor,
          rack: addForm.rack,
          shelf: addForm.shelf,
        },
      };

      const res = await api.post('/library/books', payload);
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Book added successfully with QR copy tokens!');
        await clearAddBookDraftOnSubmit();
        setIsAddModalOpen(false);
        setAddForm({
          isbn: '',
          title: '',
          author: '',
          publisher: '',
          edition: '',
          category: 'Computer Science',
          totalCopies: 3,
          floor: '1',
          rack: 'B',
          shelf: '2',
          coverImageUrl: '',
        });
        fetchCatalog();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to create book');
    } finally {
      setActionLoading(false);
    }
  };

  const handleIssueBook = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const res = await api.post('/library/issue-qr', issueForm);
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Book issued successfully!');
        setIsIssueModalOpen(false);
        setIssueForm({ bookId: '', qrToken: '', rollNo: '', loanDays: 14 });
        setSelectedBookForIssue(null);
        fetchCatalog();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to issue book copy');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReturnBook = async (e) => {
    e.preventDefault();
    try {
      setActionLoading(true);
      const payload = {
        ...returnForm,
        fineCollectedNow,
        waiveFine,
      };
      const res = await api.post('/library/return-qr', payload);
      if (res.data?.success) {
        toastSuccess(res.data.message || 'Book returned and checked in!');
        setIsReturnModalOpen(false);
        setReturnForm({ qrToken: '', transactionId: '', condition: 'good', notes: '' });
        setFineCollectedNow(false);
        setWaiveFine(false);
        fetchCatalog();
        if (activeTab === 'loans') fetchLoans();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to return book');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteBook = async (bookId) => {
    if (!(await confirm({ title: 'Delete Book', description: 'Are you sure you want to delete this book from the catalog?', confirmLabel: 'Delete' }))) return;
    try {
      const res = await api.delete(`/library/books/${bookId}`);
      if (res.data?.success) {
        toastSuccess('Book removed from catalog');
        fetchCatalog();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to delete book');
    }
  };

  // Bulk Import Configuration
  const bulkImportColumns = [
    { key: 'title', label: 'Book Title', required: true },
    { key: 'author', label: 'Author(s)', required: true },
    { key: 'isbn', label: 'ISBN (10 or 13 digits)', required: false },
    { key: 'category', label: 'Category', required: false },
    { key: 'totalCopies', label: 'Copies Count', required: false },
    { key: 'shelfLocation', label: 'Shelf Location', required: false },
    { key: 'publisher', label: 'Publisher', required: false },
    { key: 'publishYear', label: 'Publication Year', required: false },
  ];

  const bulkImportExample = [
    {
      title: 'Introduction to Algorithms',
      author: 'Thomas H. Cormen',
      isbn: '9780262033848',
      category: 'Computer Science',
      totalCopies: 5,
      shelfLocation: 'Rack 3 - Shelf A',
      publisher: 'MIT Press',
      publishYear: 2009,
    },
    {
      title: 'Clean Code: A Handbook of Agile Software Craftsmanship',
      author: 'Robert C. Martin',
      isbn: '9780132350884',
      category: 'Software Engineering',
      totalCopies: 3,
      shelfLocation: 'Rack 4 - Shelf B',
      publisher: 'Prentice Hall',
      publishYear: 2008,
    },
    {
      title: 'Advanced Engineering Mathematics',
      author: 'Erwin Kreyszig',
      isbn: '9780470458365',
      category: 'Mathematics',
      totalCopies: 4,
      shelfLocation: 'Rack 1 - Shelf C',
      publisher: 'Wiley',
      publishYear: 2011,
    },
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <BookOpen className="w-7 h-7 text-primary" />
            Smart QR Library Management
          </h1>
          <p className="text-sm text-ink-soft mt-1">
            Auto-enriching ISBN catalog, tamper-resistant QR copies, rapid check-out/return, and bulk catalog import.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setIsBulkImportOpen(true)}
            className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-status-success-text" />
            Bulk Import Catalog
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsReturnModalOpen(true)}
            className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Return Book (QR)
          </Button>
          <Button
            onClick={() => setIsAddModalOpen(true)}
            className="text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Book
          </Button>
        </div>
      </div>

      {/* Metrics Row - Clickable Interactive Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card
            onClick={() => {
              setActiveTab("catalog");
              setSelectedCategory("all");
            }}
            className="p-4 border-line hover:border-primary/50 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-soft uppercase group-hover:text-primary transition">Total Unique Titles</p>
              <BookOpen className="w-4 h-4 text-ink-faint group-hover:text-primary transition" />
            </div>
            <h3 className="text-2xl font-black text-ink mt-1">{stats.totalBooks}</h3>
            <p className="text-[11px] text-ink-soft mt-0.5">Catalog Titles • Click to View</p>
          </Card>

          <Card
            onClick={() => {
              setActiveTab("catalog");
            }}
            className="p-4 border-line hover:border-emerald-500/50 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-soft uppercase group-hover:text-status-success-text transition">Physical Copies</p>
              <Layers className="w-4 h-4 text-ink-faint group-hover:text-status-success-text transition" />
            </div>
            <h3 className="text-2xl font-black text-status-success-text mt-1">{stats.availableCopies} / {stats.totalCopies}</h3>
            <p className="text-[11px] text-ink-soft mt-0.5">Available on Shelves • Click to View</p>
          </Card>

          <Card
            onClick={() => {
              setActiveTab("loans");
              setLoansFilter("active");
            }}
            className="p-4 border-line hover:border-blue-500/50 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-soft uppercase group-hover:text-status-info-text transition">Active Borrowed Loans</p>
              <Users className="w-4 h-4 text-ink-faint group-hover:text-status-info-text transition" />
            </div>
            <h3 className="text-2xl font-black text-status-info-text mt-1">{stats.activeIssued}</h3>
            <p className="text-[11px] text-ink-soft mt-0.5">Checked-out Copies • Click to Track</p>
          </Card>

          <Card
            onClick={() => {
              setActiveTab("loans");
              setLoansFilter("overdue");
            }}
            className="p-4 border-line hover:border-amber-500/50 hover:shadow-xs transition-all cursor-pointer group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink-soft uppercase group-hover:text-status-warning-text transition">Overdue Items</p>
              <Clock className="w-4 h-4 text-ink-faint group-hover:text-status-warning-text transition" />
            </div>
            <h3 className="text-2xl font-black text-status-warning-text mt-1">{stats.activeOverdue}</h3>
            <p className="text-[11px] text-ink-soft mt-0.5">Fine Accruing • Click to Manage</p>
          </Card>
        </div>
      )}

      {/* Main Tab Switcher: Catalog vs Active Loans */}
      <div className="flex items-center gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("catalog")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "catalog"
              ? "bg-slate-900 text-white shadow-xs"
              : "text-ink-soft hover:text-ink hover:bg-surface-container"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Catalog Inventory ({books.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("loans");
            fetchLoans();
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === "loans"
              ? "bg-primary text-white shadow-xs"
              : "text-ink-soft hover:text-ink hover:bg-surface-container"
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Active Loans & Borrowers Ledger</span>
          {(stats?.activeIssued || 0) > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                activeTab === "loans" ? "bg-surface/20 text-white" : "bg-primary-soft text-primary-dark"
              }`}
            >
              {(stats?.activeIssued || 0) + (stats?.activeOverdue || 0)}
            </span>
          )}
        </button>
      </div>

      {activeTab === "catalog" && (
        <>
          {/* Filter / Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 absolute left-3 top-3 text-ink-faint" />
          <input
            type="text"
            placeholder="Search by title, author, or ISBN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary"
          >
            <option value="all">All Categories</option>
            <option value="Computer Science">Computer Science</option>
            <option value="Electronics">Electronics</option>
            <option value="Mechanical">Mechanical</option>
            <option value="Mathematics">Mathematics</option>
            <option value="General">General</option>
          </select>
        </div>
      </div>

      {/* Books Catalog Grid */}
      {loading ? (
        <div className="flex items-center justify-center p-16 text-ink-soft gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span className="text-sm font-medium">Loading catalog inventory...</span>
        </div>
      ) : books.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 border-line">
          <BookOpen className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <h3 className="font-bold text-ink">No books found in catalog</h3>
          <p className="text-xs text-ink-soft mt-1 max-w-sm mx-auto">
            Add books manually with automatic ISBN lookup or use Bulk Import to load a full spreadsheet of books.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Button size="sm" onClick={() => setIsBulkImportOpen(true)} variant="outline">
              Bulk Import CSV
            </Button>
            <Button size="sm" onClick={() => setIsAddModalOpen(true)}>
              Add Single Book
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {books.map((b) => (
            <Card key={b._id} className="p-5 border-line flex flex-col justify-between hover:shadow-md transition">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-3">
                    {b.coverImageUrl ? (
                      <img
                        src={b.coverImageUrl}
                        alt={b.title}
                        className="w-14 h-20 object-cover rounded-md shadow-xs shrink-0 border border-line"
                      />
                    ) : (
                      <div className="w-14 h-20 rounded-md bg-surface-container flex items-center justify-center text-ink-faint shrink-0 border border-line">
                        <BookOpen className="w-6 h-6" />
                      </div>
                    )}
                    <div>
                      <Badge className="text-[10px] bg-surface-container text-ink-muted">{b.category}</Badge>
                      <h4 className="font-bold text-sm text-ink mt-1 line-clamp-2">{b.title}</h4>
                      <p className="text-xs text-ink-soft mt-0.5">{b.author}</p>
                      <p className="text-[11px] font-mono text-ink-faint mt-1">ISBN: {b.isbn}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDeleteBook(b._id)}
                    className="p-1 text-ink-faint hover:text-status-error-text transition"
                    title="Delete book"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-4 pt-3 border-t border-line/60 flex items-center justify-between text-xs text-ink-soft">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    Shelf {b.shelfLocation?.rack || 'A'}-{b.shelfLocation?.shelf || '1'} (F{b.shelfLocation?.floor || '1'})
                  </span>
                  <span className="flex items-center gap-1 font-semibold text-ink">
                    <Layers className="w-3.5 h-3.5 text-ink-faint" />
                    {b.availableCopies} / {b.totalCopies} Available
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-line/60 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelectedBookForCopies(b)}
                  leftIcon={QrCode}
                  className="text-xs font-semibold px-2.5"
                  title="View individual copy numbers, QR tokens, and print labels"
                >
                  Copies & QR
                </Button>
                <Button
                  size="sm"
                  disabled={b.availableCopies <= 0}
                  onClick={() => {
                    setSelectedBookForIssue(b);
                    setIssueForm((prev) => ({ ...prev, bookId: b._id, qrToken: '' }));
                    setSelectedBorrower(null);
                    setBorrowerSearchQuery('');
                    setIsIssueModalOpen(true);
                  }}
                  className="flex-1 text-xs font-bold disabled:opacity-50"
                >
                  {b.availableCopies > 0 ? 'Issue Copy' : 'All Issued'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      </>
    )}

      {/* View 2: Active Loans & Borrowers Ledger */}
      {activeTab === "loans" && (
        <div className="space-y-4">
          {/* Loans Filters & Search */}
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-surface p-4 rounded-2xl border border-line">
            <div className="relative w-full sm:w-96">
              <Search className="w-4 h-4 absolute left-3 top-3 text-ink-faint" />
              <input
                type="text"
                placeholder="Search by student roll no, name, or book title..."
                value={loansSearch}
                onChange={(e) => setLoansSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-surface-subtle border border-line rounded-xl text-ink placeholder-slate-400 focus:outline-none focus:border-primary transition"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-bold text-ink-soft">Status:</span>
              <select
                value={loansFilter}
                onChange={(e) => setLoansFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-surface-subtle border border-line rounded-lg font-semibold text-ink focus:outline-none focus:border-primary"
              >
                <option value="all">All Records</option>
                <option value="active">All Active (Issued + Overdue)</option>
                <option value="issued">Issued (On-Time)</option>
                <option value="overdue">Overdue (Accruing Fines)</option>
                <option value="returned">Returned / History</option>
              </select>

              <Button size="sm" variant="outline" onClick={fetchLoans}>
                Refresh
              </Button>
            </div>
          </div>

          {/* Loans Table */}
          {loansLoading ? (
            <div className="flex items-center justify-center p-16 text-ink-soft gap-3 bg-surface rounded-2xl border border-line">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              <span className="text-sm font-medium">Loading loans and borrower roster...</span>
            </div>
          ) : loans.length === 0 ? (
            <Card className="p-12 text-center border-dashed border-2 border-line">
              <BookMarked className="w-12 h-12 mx-auto mb-3 text-slate-300" />
              <h3 className="font-bold text-ink">No loan records found</h3>
              <p className="text-xs text-ink-soft mt-1 max-w-sm mx-auto">
                No borrowed book transactions match this filter. When copies are checked out, borrower records appear here with live return countdowns and 1-click check-in.
              </p>
            </Card>
          ) : (
            <div className="bg-surface rounded-2xl border border-line overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-surface-subtle border-b border-line font-mono uppercase text-ink-soft">
                    <tr>
                      <th className="py-3 px-4">Book Title</th>
                      <th className="py-3 px-4">Copy # / QR Token</th>
                      <th className="py-3 px-4">Borrower Student</th>
                      <th className="py-3 px-4">Issue Date</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Status & Fines</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {loans.map((loan) => (
                      <tr key={loan._id} className="hover:bg-surface-subtle/60 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {loan.bookId?.coverImageUrl ? (
                              <img src={loan.bookId.coverImageUrl} alt="" className="w-8 h-11 object-cover rounded shadow-xs shrink-0" />
                            ) : (
                              <div className="w-8 h-11 rounded bg-surface-container flex items-center justify-center text-ink-faint shrink-0">
                                <BookOpen className="w-4 h-4" />
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-ink line-clamp-1">{loan.bookId?.title || "Book Title"}</p>
                              <p className="text-[11px] text-ink-soft">by {loan.bookId?.author || "Author"}</p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 font-mono">
                          <span className="font-bold text-ink">Copy #{loan.copyNumber}</span>
                          <span className="text-[10px] text-ink-faint block truncate max-w-[130px]">
                            {loan.qrCodeToken}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <p className="font-bold text-ink">{loan.userId?.name || "Student"}</p>
                          <p className="font-mono text-[11px] text-primary font-semibold">
                            {loan.userId?.rollNo || loan.userId?.enrollmentNumber || loan.userId?.email}
                          </p>
                          <p className="text-[10px] text-ink-faint">
                            {loan.userId?.branch ? `${loan.userId.branch} • ` : ""}{loan.userId?.section ? `Sec ${loan.userId.section}` : ""}
                          </p>
                        </td>

                        <td className="py-3 px-4 text-ink-soft">
                          {new Date(loan.issueDate).toLocaleDateString()}
                        </td>

                        <td className="py-3 px-4">
                          <span className={loan.isOverdue ? "font-bold text-status-error-text" : "font-medium text-ink"}>
                            {new Date(loan.dueDate).toLocaleDateString()}
                          </span>
                          {!loan.isOverdue && loan.status === 'issued' && (
                            <span className="text-[10px] text-status-success-text block">
                              {loan.daysRemaining}d left
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4">
                          {loan.status === 'returned' ? (
                            <Badge className="bg-surface-container text-ink-muted">Returned</Badge>
                          ) : loan.isOverdue ? (
                            <div>
                              <Badge className="bg-status-error-bg text-status-error-text border-status-error-border">
                                Overdue ({loan.daysOverdue}d)
                              </Badge>
                              <span className="text-[11px] font-bold text-status-error-text block mt-0.5">
                                Fine: ₹{loan.estimatedFine}
                              </span>
                            </div>
                          ) : (
                            <Badge className="bg-status-success-bg text-status-success-text border-status-success-border">
                              Active Loan
                            </Badge>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right">
                          {loan.status !== 'returned' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReturnForm({
                                  transactionId: loan._id,
                                  qrToken: loan.qrCodeToken,
                                  condition: 'good',
                                  notes: '',
                                });
                                setFineCollectedNow(false);
                                setWaiveFine(false);
                                setIsReturnModalOpen(true);
                              }}
                              className="text-xs font-bold text-status-success-text hover:bg-status-success-bg border-status-success-border"
                            >
                              Check-In
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Add Book */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add Book to Catalog" size="lg">
        <form onSubmit={handleCreateBook} className="space-y-4 py-1">
          <DraftRestoredBanner
            hasDraft={hasAddBookDraft}
            draftRestoredTime={addBookDraftTime}
            onDiscard={() => discardAddBookDraft({
              isbn: '',
              title: '',
              author: '',
              publisher: '',
              edition: '',
              category: 'Computer Science',
              totalCopies: 3,
              floor: '1',
              rack: 'B',
              shelf: '2',
              coverImageUrl: '',
            })}
          />
          {/* ISBN & Title Search Bar */}
          <div className="p-3 bg-surface-subtle rounded-xl border border-line space-y-2">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-xs font-bold text-ink-muted mb-1 block">ISBN (10 or 13 digits)</label>
                <input
                  type="text"
                  placeholder="e.g. 9780132350884 (Clean Code)"
                  value={addForm.isbn}
                  onChange={(e) => setAddForm({ ...addForm, isbn: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                loading={isbnSearching}
                onClick={handleIsbnLookup}
                className="text-xs font-bold flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Auto-Fill by ISBN
              </Button>
            </div>
            <div className="flex items-center justify-between text-xs text-ink-soft pt-1 border-t border-line">
              <span>Don't know the exact ISBN?</span>
              <button
                type="button"
                onClick={() => setIsTitleSearchModalOpen(true)}
                className="text-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" /> Search OpenLibrary by Title &rarr;
              </button>
            </div>
          </div>

          <Input
            label="Book Title *"
            required
            placeholder="e.g. Clean Code: A Handbook of Agile Software Craftsmanship"
            value={addForm.title}
            onChange={(e) => setAddForm({ ...addForm, title: e.target.value })}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Author *"
              required
              placeholder="e.g. Robert C. Martin"
              value={addForm.author}
              onChange={(e) => setAddForm({ ...addForm, author: e.target.value })}
            />
            <Input
              label="Publisher"
              placeholder="e.g. Prentice Hall"
              value={addForm.publisher}
              onChange={(e) => setAddForm({ ...addForm, publisher: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-ink-muted mb-1 block">Category</label>
              <select
                value={addForm.category}
                onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="Computer Science">Computer Science</option>
                <option value="Electronics">Electronics</option>
                <option value="Mechanical">Mechanical</option>
                <option value="Mathematics">Mathematics</option>
                <option value="General">General</option>
              </select>
            </div>
            <Input
              label="Total Copies"
              type="number"
              min="1"
              value={addForm.totalCopies}
              onChange={(e) => setAddForm({ ...addForm, totalCopies: parseInt(e.target.value, 10) || 1 })}
            />
            <Input
              label="Rack / Shelf"
              placeholder="B-2"
              value={`${addForm.rack}-${addForm.shelf}`}
              onChange={(e) => {
                const parts = e.target.value.split('-');
                setAddForm({ ...addForm, rack: parts[0] || 'A', shelf: parts[1] || '1' });
              }}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button variant="outline" type="button" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={actionLoading} className="font-bold">
              Add to Catalog & Mint QR Tokens
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: OpenLibrary Search by Title */}
      <Modal
        isOpen={isTitleSearchModalOpen}
        onClose={() => setIsTitleSearchModalOpen(false)}
        title="Search OpenLibrary Catalog by Title or Keyword"
        size="lg"
      >
        <div className="space-y-4 py-1">
          <form onSubmit={handleSearchTitle} className="flex gap-2">
            <input
              type="text"
              placeholder="e.g. Data Structures, Artificial Intelligence, Cormen..."
              value={titleSearchQuery}
              onChange={(e) => setTitleSearchQuery(e.target.value)}
              className="flex-1 px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <Button type="submit" loading={titleSearching} className="font-bold text-xs flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" /> Search
            </Button>
          </form>

          {titleSearching ? (
            <div className="py-8 text-center text-ink-soft">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
              <span className="text-xs font-semibold">Querying OpenLibrary international registry...</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {titleSearchResults.map((b, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 bg-surface-subtle border border-line rounded-xl hover:bg-surface-container transition"
                >
                  <div className="flex items-center gap-3">
                    {b.coverUrl ? (
                      <img src={b.coverUrl} alt={b.title} className="w-10 h-14 object-cover rounded shadow-xs" />
                    ) : (
                      <div className="w-10 h-14 bg-surface-container-high rounded flex items-center justify-center text-ink-faint">
                        <BookOpen className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <h5 className="font-bold text-sm text-ink leading-snug">{b.title}</h5>
                      <p className="text-xs text-ink-soft">by {b.author}</p>
                      <p className="text-[11px] text-ink-faint">
                        {b.publisher ? `${b.publisher} • ` : ''}{b.firstPublishYear || ''} {b.isbn ? `• ISBN: ${b.isbn}` : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => handleSelectTitleResult(b)}
                    className="text-xs font-bold shrink-0 ml-2"
                  >
                    Select & Fill
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal 2: Issue Book (QR or Manual) */}
      <Modal isOpen={isIssueModalOpen} onClose={() => setIsIssueModalOpen(false)} title="Issue Book Copy">
        <form onSubmit={handleIssueBook} className="space-y-4 py-1">
          {selectedBookForIssue && (
            <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-primary shrink-0" />
              <div>
                <p className="text-sm font-bold text-ink">{selectedBookForIssue.title}</p>
                <p className="text-xs text-ink-soft">by {selectedBookForIssue.author}</p>
              </div>
            </div>
          )}

          {/* Student Search & Auto-complete */}
          <div className="relative">
            <label className="text-xs font-bold text-ink-muted mb-1 block">
              Borrower (Student Roll No / Name) *
            </label>
            <input
              type="text"
              required
              placeholder="Type roll number or student name (e.g. APEX26CS001)..."
              value={borrowerSearchQuery || issueForm.rollNo}
              onChange={(e) => handleBorrowerSearch(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            />

            {searchingBorrowers && (
              <span className="text-[11px] text-ink-faint mt-1 block">Searching verified students...</span>
            )}

            {matchedBorrowers.length > 0 && (
              <div className="absolute z-20 left-0 right-0 mt-1 bg-surface border border-line rounded-xl shadow-lg max-h-48 overflow-y-auto divide-y divide-line/60">
                {matchedBorrowers.map((u) => (
                  <div
                    key={u._id}
                    onClick={() => handleSelectBorrower(u)}
                    className="p-2.5 hover:bg-surface-subtle cursor-pointer flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">{u.name}</p>
                      <p className="text-ink-soft font-mono text-[11px]">Roll: {u.rollNo || u.enrollmentNumber || u.email}</p>
                    </div>
                    <div className="text-right">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        u.canBorrow ? "bg-status-success-bg text-status-success-text" : "bg-status-error-bg text-status-error-text"
                      }`}>
                        {u.activeBorrows}/{u.maxLimit} Books
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {selectedBorrower && (
              <div className="mt-2 p-2 bg-status-success-bg border border-status-success-border rounded-lg flex items-center justify-between text-xs text-status-success-text">
                <span>Selected: <strong>{selectedBorrower.name}</strong> ({selectedBorrower.rollNo})</span>
                <span className="font-semibold">{selectedBorrower.activeBorrows}/{selectedBorrower.maxLimit} books active</span>
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Copy QR Token (Scan or Select)</label>
            <select
              value={issueForm.qrToken}
              onChange={(e) => setIssueForm({ ...issueForm, qrToken: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Auto-select next available copy</option>
              {(selectedBookForIssue?.copies || [])
                .filter((c) => c.status === 'available')
                .map((c) => (
                  <option key={c.copyNumber} value={c.qrCodeToken}>
                    Copy #{c.copyNumber} ({c.qrCodeToken})
                  </option>
                ))}
            </select>
          </div>

          <Input
            label="Loan Duration (Days)"
            type="number"
            min="1"
            max="60"
            value={issueForm.loanDays}
            onChange={(e) => setIssueForm({ ...issueForm, loanDays: parseInt(e.target.value, 10) || 14 })}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button variant="outline" type="button" onClick={() => setIsIssueModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={actionLoading} className="font-bold">
              Confirm & Issue Copy
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Return Book */}
      <Modal isOpen={isReturnModalOpen} onClose={() => setIsReturnModalOpen(false)} title="Return Borrowed Book (Desk Check-In)">
        <form onSubmit={handleReturnBook} className="space-y-4 py-1">
          {/* Active Loans quick selector */}
          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">
              Select Active Loan (Or Scan QR Token Below)
            </label>
            <select
              value={returnForm.transactionId || ""}
              onChange={(e) => {
                const selLoan = loans.find((l) => l._id === e.target.value);
                if (selLoan) {
                  setReturnForm((prev) => ({
                    ...prev,
                    transactionId: selLoan._id,
                    qrToken: selLoan.qrCodeToken,
                  }));
                } else {
                  setReturnForm((prev) => ({ ...prev, transactionId: "" }));
                }
              }}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">-- Choose active borrower loan or enter token below --</option>
              {loans
                .filter((l) => l.status !== 'returned')
                .map((l) => (
                  <option key={l._id} value={l._id}>
                    [{l.userId?.rollNo || l.userId?.name}] {l.bookId?.title} (Copy #{l.copyNumber}) {l.isOverdue ? '⚠️ Overdue' : ''}
                  </option>
                ))}
            </select>
          </div>

          <Input
            label="Physical Copy QR Token *"
            required
            placeholder="e.g. AE-LIB-1-9a7bc... or scan barcode"
            value={returnForm.qrToken}
            onChange={(e) => setReturnForm({ ...returnForm, qrToken: e.target.value })}
          />

          {/* Overdue Fine Options */}
          <div className="p-3 bg-surface-subtle border border-line rounded-xl space-y-2">
            <span className="text-xs font-bold text-ink-muted block">Overdue Fine Settlement Policy:</span>
            <div className="flex flex-col sm:flex-row gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fineCollectedNow}
                  onChange={(e) => {
                    setFineCollectedNow(e.target.checked);
                    if (e.target.checked) setWaiveFine(false);
                  }}
                  className="rounded border-line text-primary focus:ring-primary"
                />
                <span className="text-ink-muted">Collected fine in cash at desk</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={waiveFine}
                  onChange={(e) => {
                    setWaiveFine(e.target.checked);
                    if (e.target.checked) setFineCollectedNow(false);
                  }}
                  className="rounded border-line text-primary focus:ring-primary"
                />
                <span className="text-ink-muted">Waive overdue fine</span>
              </label>
            </div>
            <p className="text-[11px] text-ink-faint">
              If unchecked, any accrued late fine will be automatically billed to the student's institutional Fee account.
            </p>
          </div>

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Returned Book Condition</label>
            <select
              value={returnForm.condition}
              onChange={(e) => setReturnForm({ ...returnForm, condition: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="good">Good (Normal Condition)</option>
              <option value="fair">Fair (Minor Wear)</option>
              <option value="damaged">Damaged (Assessment Required)</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button variant="outline" type="button" onClick={() => setIsReturnModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={actionLoading} className="font-bold">
              Check-In Book
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: View Copies & Printable QR Labels */}
      <Modal
        isOpen={Boolean(selectedBookForCopies)}
        onClose={() => setSelectedBookForCopies(null)}
        title="Physical Copies & Printable QR Labels"
        size="lg"
      >
        {selectedBookForCopies && (
          <div className="space-y-4 py-1">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-surface-subtle border border-line rounded-xl">
              <div>
                <h4 className="font-bold text-sm text-ink">{selectedBookForCopies.title}</h4>
                <p className="text-xs text-ink-soft">by {selectedBookForCopies.author} • ISBN: {selectedBookForCopies.isbn}</p>
                <p className="text-[11px] text-ink-soft mt-0.5">
                  Shelf Location: Rack {selectedBookForCopies.shelfLocation?.rack || 'A'} - Shelf {selectedBookForCopies.shelfLocation?.shelf || '1'} (Floor {selectedBookForCopies.shelfLocation?.floor || '1'})
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={handlePrintLabels} leftIcon={Printer} className="text-xs font-bold">
                  Print Stickers
                </Button>
              </div>
            </div>

            {/* Quick Add More Copies */}
            <form onSubmit={handleAddCopies} className="flex items-center gap-2 p-3 bg-primary/5 border border-primary/20 rounded-xl">
              <span className="text-xs font-bold text-ink-muted">Add More Physical Copies:</span>
              <input
                type="number"
                min="1"
                max="50"
                value={copiesToAddCount}
                onChange={(e) => setCopiesToAddCount(e.target.value)}
                className="w-20 px-2.5 py-1 text-xs bg-surface border border-line rounded font-bold text-ink"
              />
              <Button type="submit" size="sm" loading={addingCopiesLoading} leftIcon={Plus} className="text-xs font-bold">
                Add Copies
              </Button>
            </form>

            {/* Copies QR Grid */}
            <div className="max-h-80 overflow-y-auto space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 print:grid-cols-3">
                {(selectedBookForCopies.copies || []).map((c) => {
                  const isAvailable = c.status === 'available';
                  return (
                    <div
                      key={c.copyNumber}
                      className="p-3 border border-line rounded-xl bg-surface flex flex-col items-center text-center shadow-xs"
                    >
                      <div className="p-2 bg-surface-subtle rounded-lg border border-line/60 mb-2">
                        <QRCodeSVG value={c.qrCodeToken} size={88} level="M" />
                      </div>

                      <span className="font-mono text-xs font-bold text-ink">
                        Copy #{c.copyNumber}
                      </span>
                      <span className="font-mono text-[10px] text-ink-faint truncate max-w-[140px] block mt-0.5">
                        {c.qrCodeToken}
                      </span>

                      <div className="mt-2">
                        <Badge
                          className={`text-[10px] ${
                            isAvailable
                              ? "bg-status-success-bg text-status-success-text border-status-success-border"
                              : c.status === "issued"
                              ? "bg-status-info-bg text-status-info-text border-status-info-border"
                              : "bg-status-warning-bg text-status-warning-text border-status-warning-border"
                          }`}
                        >
                          {c.status.toUpperCase()}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-line/60">
              <Button variant="outline" onClick={() => setSelectedBookForCopies(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={isBulkImportOpen}
        onClose={() => setIsBulkImportOpen(false)}
        endpoint="/library/bulk"
        bodyKey="books"
        example={bulkImportExample}
        itemLabel="books"
        columns={bulkImportColumns}
        onImported={() => {
          fetchCatalog();
          toastSuccess('Library books imported and merged successfully!');
        }}
      />
    </div>
  );
}
