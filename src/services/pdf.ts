import * as pdfjsLib from 'pdfjs-dist';
import { PDFBookmark } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

export class PDFService {
  async loadPDF(file: Blob): Promise<pdfjsLib.PDFDocumentProxy> {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    return await loadingTask.promise;
  }

  async getPageCount(file: Blob): Promise<number> {
    const pdf = await this.loadPDF(file);
    return pdf.numPages;
  }

  async renderPage(
    pdf: pdfjsLib.PDFDocumentProxy,
    pageNumber: number,
    scale: number = 1
  ): Promise<string> {
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not get canvas context');

    canvas.height = viewport.height;
    canvas.width = viewport.width;

    await page.render({
      canvasContext: context,
      viewport: viewport,
    }).promise;

    return canvas.toDataURL();
  }

  async generateThumbnail(file: Blob): Promise<string> {
    const pdf = await this.loadPDF(file);
    return await this.renderPage(pdf, 1, 0.3);
  }

  async getBookmarks(pdf: pdfjsLib.PDFDocumentProxy): Promise<PDFBookmark[]> {
    const outline = await pdf.getOutline();
    if (!outline) return [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const processOutline = async (items: any[]): Promise<PDFBookmark[]> => {
      const bookmarks: PDFBookmark[] = [];

      for (const item of items) {
        let pageNumber = 1;
        
        try {
          if (item.dest) {
            const dest = typeof item.dest === 'string' 
              ? await pdf.getDestination(item.dest)
              : item.dest;
            
            if (dest && dest[0]) {
              const pageRef = dest[0];
              const pageIndex = await pdf.getPageIndex(pageRef);
              pageNumber = pageIndex + 1;
            }
          }
        } catch (e) {
          console.warn('Error getting page number for bookmark:', e);
        }

        const bookmark: PDFBookmark = {
          title: item.title,
          pageNumber,
        };

        if (item.items && item.items.length > 0) {
          bookmark.children = await processOutline(item.items);
        }

        bookmarks.push(bookmark);
      }

      return bookmarks;
    };

    return processOutline(outline);
  }
}

export const pdfService = new PDFService();
