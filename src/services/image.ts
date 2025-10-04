import JSZip from 'jszip';

export class ImageService {
  async extractImagesFromZip(file: Blob): Promise<string[]> {
    const zip = new JSZip();
    const zipData = await zip.loadAsync(file);
    
    const imageFiles: { name: string; file: JSZip.JSZipObject }[] = [];
    
    zipData.forEach((relativePath, file) => {
      if (!file.dir && this.isImageFile(relativePath)) {
        imageFiles.push({ name: relativePath, file });
      }
    });

    imageFiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    const images: string[] = [];
    for (const { file } of imageFiles) {
      const blob = await file.async('blob');
      const dataUrl = await this.blobToDataUrl(blob);
      images.push(dataUrl);
    }

    return images;
  }

  isImageFile(filename: string): boolean {
    const ext = filename.toLowerCase().split('.').pop();
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext || '');
  }

  async blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async generateThumbnail(imageDataUrl: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get canvas context'));
          return;
        }

        const maxSize = 200;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxSize) {
            height = (height * maxSize) / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = (width * maxSize) / height;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL());
      };
      img.onerror = reject;
      img.src = imageDataUrl;
    });
  }
}

export const imageService = new ImageService();
