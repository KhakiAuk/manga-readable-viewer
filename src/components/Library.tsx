import { useState, useEffect, useCallback } from 'react';
import { Book, SortOrder } from '../types';
import { db } from '../services/db';
import { pdfService } from '../services/pdf';
import { imageService } from '../services/image';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Card } from './ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Search, Upload, BookOpen, Trash2 } from 'lucide-react';
import { Alert, AlertDescription } from './ui/alert';

interface LibraryProps {
  onOpenBook: (bookId: string) => void;
}

export function Library({ onOpenBook }: LibraryProps) {
  const [books, setBooks] = useState<Book[]>([]);
  const [filteredBooks, setFilteredBooks] = useState<Book[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('date-desc');
  const [isLoading, setIsLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string>('');

  const loadBooks = useCallback(async () => {
    try {
      const allBooks = await db.getAllBooks();
      setBooks(allBooks);
    } catch (err) {
      setError('書籍の読み込みに失敗しました');
      console.error(err);
    }
  }, []);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  useEffect(() => {
    const filtered = books.filter(book =>
      book.title.toLowerCase().includes(searchQuery.toLowerCase())
    );

    filtered.sort((a, b) => {
      switch (sortOrder) {
        case 'date-desc':
          return b.addedAt - a.addedAt;
        case 'date-asc':
          return a.addedAt - b.addedAt;
        case 'title-asc':
          return a.title.localeCompare(b.title, 'ja');
        case 'title-desc':
          return b.title.localeCompare(a.title, 'ja');
        case 'recent':
          return (b.lastReadAt || 0) - (a.lastReadAt || 0);
        default:
          return 0;
      }
    });

    setFilteredBooks(filtered);
  }, [books, searchQuery, sortOrder]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsLoading(true);
    setError('');

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        await processFile(file);
      }
      await loadBooks();
    } catch (err) {
      setError('ファイルの処理に失敗しました');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  const processFile = async (file: File) => {
    const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const fileName = file.name.replace(/\.[^/.]+$/, '');

    if (file.type === 'application/pdf') {
      const pageCount = await pdfService.getPageCount(file);
      const thumbnail = await pdfService.generateThumbnail(file);
      const pdf = await pdfService.loadPDF(file);
      const bookmarks = await pdfService.getBookmarks(pdf);

      const book: Book = {
        id,
        title: fileName,
        type: 'pdf',
        fileData: file,
        fileName: file.name,
        totalPages: pageCount,
        thumbnail,
        bookmarks,
        addedAt: Date.now(),
      };

      await db.addBook(book);
    } else if (file.name.endsWith('.zip')) {
      const images = await imageService.extractImagesFromZip(file);
      const thumbnail = images.length > 0 
        ? await imageService.generateThumbnail(images[0])
        : undefined;

      const book: Book = {
        id,
        title: fileName,
        type: 'images',
        fileData: file,
        fileName: file.name,
        totalPages: images.length,
        thumbnail,
        addedAt: Date.now(),
      };

      await db.addBook(book);
    } else if (imageService.isImageFile(file.name)) {
      const dataUrl = await imageService.blobToDataUrl(file);
      const thumbnail = await imageService.generateThumbnail(dataUrl);

      const book: Book = {
        id,
        title: fileName,
        type: 'images',
        fileData: file,
        fileName: file.name,
        totalPages: 1,
        thumbnail,
        addedAt: Date.now(),
      };

      await db.addBook(book);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files);
    }
  };

  const handleDelete = async (bookId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('この書籍を削除しますか？')) {
      try {
        await db.deleteBook(bookId);
        await loadBooks();
      } catch (err) {
        setError('書籍の削除に失敗しました');
        console.error(err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto p-6">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">マンガビューア</h1>
          <p className="text-gray-600">快適な読書体験をお楽しみください</p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div
          className={`border-2 border-dashed rounded-lg p-12 mb-8 text-center transition-colors ${
            dragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white'
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
          <p className="text-lg text-gray-700 mb-2">
            ファイルをドラッグ＆ドロップ
          </p>
          <p className="text-sm text-gray-500 mb-4">
            PDF、画像ファイル（JPG、PNG）、ZIPファイルに対応
          </p>
          <label htmlFor="file-upload">
            <Button asChild disabled={isLoading}>
              <span className="cursor-pointer">
                {isLoading ? '処理中...' : 'ファイルを選択'}
              </span>
            </Button>
          </label>
          <input
            id="file-upload"
            type="file"
            className="hidden"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.zip"
            onChange={(e) => handleFileUpload(e.target.files)}
            disabled={isLoading}
          />
        </div>

        <div className="flex gap-4 mb-6">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <Input
              type="text"
              placeholder="書籍を検索..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={sortOrder} onValueChange={(value) => setSortOrder(value as SortOrder)}>
            <SelectTrigger className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date-desc">追加日時（新しい順）</SelectItem>
              <SelectItem value="date-asc">追加日時（古い順）</SelectItem>
              <SelectItem value="title-asc">タイトル（昇順）</SelectItem>
              <SelectItem value="title-desc">タイトル（降順）</SelectItem>
              <SelectItem value="recent">最近読んだ順</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filteredBooks.length === 0 ? (
          <div className="text-center py-16">
            <BookOpen className="mx-auto h-16 w-16 text-gray-300 mb-4" />
            <p className="text-gray-500 text-lg">
              {searchQuery ? '検索結果が見つかりませんでした' : '書籍がありません'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {filteredBooks.map((book) => (
              <Card
                key={book.id}
                className="cursor-pointer hover:shadow-lg transition-shadow group"
                onClick={() => onOpenBook(book.id)}
              >
                <div className="relative aspect-[3/4] bg-gray-200 rounded-t-lg overflow-hidden">
                  {book.thumbnail ? (
                    <img
                      src={book.thumbnail}
                      alt={book.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <BookOpen className="h-16 w-16 text-gray-400" />
                    </div>
                  )}
                  <Button
                    variant="destructive"
                    size="icon"
                    className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => handleDelete(book.id, e)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="p-3">
                  <h3 className="font-semibold text-sm truncate mb-1">{book.title}</h3>
                  <p className="text-xs text-gray-500">
                    {book.totalPages}ページ
                    {book.lastReadPage && ` • ${book.lastReadPage}ページまで読了`}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
