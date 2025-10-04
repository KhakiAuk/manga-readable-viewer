import { useState, useEffect, useRef } from 'react';
import { useGesture } from '@use-gesture/react';
import * as pdfjsLib from 'pdfjs-dist';
import { Book, FitMode, PDFBookmark } from '../types';
import { db } from '../services/db';
import { pdfService } from '../services/pdf';
import { imageService } from '../services/image';
import { Button } from './ui/button';
import { ScrollArea } from './ui/scroll-area';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Grid3x3,
  BookMarked,
} from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

interface ReaderProps {
  bookId: string;
  onClose: () => void;
}

export function Reader({ bookId, onClose }: ReaderProps) {
  const [book, setBook] = useState<Book | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pages, setPages] = useState<string[]>([]);
  const [scale, setScale] = useState(1);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [showThumbnails, setShowThumbnails] = useState(false);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pdfRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);

  useEffect(() => {
    loadBook();
  }, [bookId]);

  useEffect(() => {
    if (book && pages.length > 0) {
      adjustScale();
    }
  }, [fitMode, book, pages]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        goToPreviousPage();
      } else if (e.key === 'ArrowRight') {
        goToNextPage();
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-') {
        zoomOut();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPage, book]);

  useEffect(() => {
    if (book && currentPage > 0) {
      const saveProgress = async () => {
        await db.saveProgress({
          bookId: book.id,
          currentPage,
          timestamp: Date.now(),
        });
        await db.updateBookLastRead(book.id, currentPage);
      };
      
      const timeoutId = setTimeout(saveProgress, 1000);
      return () => clearTimeout(timeoutId);
    }
  }, [book, currentPage]);

  const loadBook = async () => {
    setIsLoading(true);
    try {
      const loadedBook = await db.getBook(bookId);
      if (!loadedBook) {
        throw new Error('Book not found');
      }

      setBook(loadedBook);

      const progress = await db.getProgress(bookId);
      const startPage = progress?.currentPage || loadedBook.lastReadPage || 1;

      if (loadedBook.type === 'pdf') {
        const pdf = await pdfService.loadPDF(loadedBook.fileData);
        pdfRef.current = pdf;

        const loadedPages: string[] = [];
        const loadedThumbnails: string[] = [];

        for (let i = 1; i <= pdf.numPages; i++) {
          const pageImage = await pdfService.renderPage(pdf, i, 2);
          loadedPages.push(pageImage);

          if (i <= 20) {
            const thumb = await pdfService.renderPage(pdf, i, 0.2);
            loadedThumbnails.push(thumb);
          }
        }

        setPages(loadedPages);
        setThumbnails(loadedThumbnails);
      } else if (loadedBook.type === 'images') {
        if (loadedBook.fileData.type === 'application/zip' || loadedBook.fileName?.endsWith('.zip')) {
          const images = await imageService.extractImagesFromZip(loadedBook.fileData);
          setPages(images);
          
          const thumbs = await Promise.all(
            images.slice(0, 20).map(img => imageService.generateThumbnail(img))
          );
          setThumbnails(thumbs);
        } else {
          const dataUrl = await imageService.blobToDataUrl(loadedBook.fileData);
          setPages([dataUrl]);
          const thumb = await imageService.generateThumbnail(dataUrl);
          setThumbnails([thumb]);
        }
      }

      setCurrentPage(startPage);
    } catch (err) {
      console.error('Failed to load book:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const adjustScale = () => {
    if (!containerRef.current || !imageRef.current) return;

    const container = containerRef.current;
    const image = imageRef.current;

    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    const imageWidth = image.naturalWidth;
    const imageHeight = image.naturalHeight;

    let newScale = 1;

    if (fitMode === 'width') {
      newScale = containerWidth / imageWidth;
    } else if (fitMode === 'height') {
      newScale = containerHeight / imageHeight;
    } else if (fitMode === 'spread') {
      const widthScale = containerWidth / (imageWidth * 2);
      const heightScale = containerHeight / imageHeight;
      newScale = Math.min(widthScale, heightScale);
    }

    setScale(newScale);
  };

  const goToNextPage = () => {
    if (book && currentPage < book.totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const goToPreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const zoomIn = () => {
    setScale(s => Math.min(s * 1.2, 5));
  };

  const zoomOut = () => {
    setScale(s => Math.max(s / 1.2, 0.1));
  };

  const handleDoubleClick = () => {
    if (scale === 1) {
      setScale(2);
    } else {
      setScale(1);
    }
  };

  const bind = useGesture({
    onDrag: ({ direction: [xDir], distance, cancel }) => {
      const dist = Array.isArray(distance) ? Math.sqrt(distance[0] ** 2 + distance[1] ** 2) : distance;
      if (dist > 50) {
        if (xDir > 0) {
          goToPreviousPage();
        } else {
          goToNextPage();
        }
        cancel();
      }
    },
    onPinch: ({ offset: [d] }) => {
      setScale(Math.max(0.5, Math.min(3, d)));
    },
  }, {
    drag: { 
      axis: 'x',
      threshold: 10,
    },
    pinch: {
      scaleBounds: { min: 0.5, max: 3 },
      rubberband: true,
    },
  });

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        zoomIn();
      } else {
        zoomOut();
      }
    }
  };

  const goToPage = (page: number) => {
    setCurrentPage(page);
    setShowThumbnails(false);
  };

  const renderBookmarks = (bookmarks: PDFBookmark[], level: number = 0) => {
    return bookmarks.map((bookmark, index) => (
      <div key={index} style={{ paddingLeft: `${level * 12}px` }}>
        <Button
          variant="ghost"
          className="w-full justify-start text-left text-sm py-2 px-3 hover:bg-gray-100"
          onClick={() => goToPage(bookmark.pageNumber)}
        >
          {bookmark.title}
        </Button>
        {bookmark.children && bookmark.children.length > 0 && (
          <div className="ml-2">
            {renderBookmarks(bookmark.children, level + 1)}
          </div>
        )}
      </div>
    ));
  };

  if (isLoading) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="text-white text-xl">読み込み中...</div>
      </div>
    );
  }

  if (!book || pages.length === 0) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="text-white text-xl">書籍が見つかりませんでした</div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black">
      <div className="absolute top-0 left-0 right-0 bg-gray-900 bg-opacity-90 z-10 p-4 flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={onClose} className="text-white">
          <ArrowLeft className="h-5 w-5" />
        </Button>

        <h1 className="text-white font-semibold flex-1 truncate">{book.title}</h1>

        <div className="flex items-center gap-2">
          <span className="text-white text-sm">
            {currentPage} / {book.totalPages}
          </span>

          <Button variant="ghost" size="icon" onClick={zoomOut} className="text-white">
            <ZoomOut className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={zoomIn} className="text-white">
            <ZoomIn className="h-5 w-5" />
          </Button>

          <Select value={fitMode} onValueChange={(value) => setFitMode(value as FitMode)}>
            <SelectTrigger className="w-32 bg-gray-800 text-white border-gray-700">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="width">幅に合わせる</SelectItem>
              <SelectItem value="height">高さに合わせる</SelectItem>
              <SelectItem value="spread">見開き</SelectItem>
            </SelectContent>
          </Select>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowThumbnails(!showThumbnails)}
            className="text-white"
          >
            <Grid3x3 className="h-5 w-5" />
          </Button>

          {book.bookmarks && book.bookmarks.length > 0 && (
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="text-white">
                  <BookMarked className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent>
                <SheetHeader>
                  <SheetTitle>目次</SheetTitle>
                </SheetHeader>
                <ScrollArea className="h-full mt-4">
                  {renderBookmarks(book.bookmarks)}
                </ScrollArea>
              </SheetContent>
            </Sheet>
          )}
        </div>
      </div>

      {showThumbnails ? (
        <div className="absolute inset-0 top-20 bg-black overflow-auto p-8">
          <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
            {pages.map((_, index) => (
              <div
                key={index}
                className={`cursor-pointer border-2 transition-all ${
                  currentPage === index + 1 ? 'border-blue-500' : 'border-gray-700'
                } hover:border-blue-400`}
                onClick={() => goToPage(index + 1)}
              >
                <img
                  src={thumbnails[index] || pages[index]}
                  alt={`Page ${index + 1}`}
                  className="w-full h-auto"
                />
                <p className="text-white text-center text-sm py-1">{index + 1}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={containerRef}
          className="absolute inset-0 top-20 flex items-center justify-center overflow-hidden"
          onWheel={handleWheel}
          {...bind()}
        >
          <div
            className="relative cursor-pointer select-none"
            style={{
              transform: `scale(${scale})`,
              transformOrigin: 'center center',
            }}
            onDoubleClick={handleDoubleClick}
          >
            <img
              ref={imageRef}
              src={pages[currentPage - 1]}
              alt={`Page ${currentPage}`}
              className="max-w-none"
              draggable={false}
              onLoad={adjustScale}
            />
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="absolute left-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 text-white hover:bg-opacity-70"
            onClick={goToPreviousPage}
            disabled={currentPage === 1}
          >
            <ChevronLeft className="h-8 w-8" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="absolute right-4 top-1/2 transform -translate-y-1/2 bg-black bg-opacity-50 text-white hover:bg-opacity-70"
            onClick={goToNextPage}
            disabled={currentPage === book.totalPages}
          >
            <ChevronRight className="h-8 w-8" />
          </Button>
        </div>
      )}
    </div>
  );
}
