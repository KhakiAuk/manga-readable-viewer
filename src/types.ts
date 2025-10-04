export interface Book {
  id: string;
  title: string;
  type: 'pdf' | 'images';
  fileData: Blob;
  fileName?: string;
  totalPages: number;
  thumbnail?: string;
  addedAt: number;
  lastReadAt?: number;
  lastReadPage?: number;
  bookmarks?: PDFBookmark[];
}

export interface PDFBookmark {
  title: string;
  pageNumber: number;
  children?: PDFBookmark[];
}

export interface ReadingProgress {
  bookId: string;
  currentPage: number;
  timestamp: number;
}

export type FitMode = 'width' | 'height' | 'spread';
export type SortOrder = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc' | 'recent';
