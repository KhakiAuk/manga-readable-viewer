import { useState, useEffect } from 'react';
import { Library } from './components/Library';
import { Reader } from './components/Reader';
import { db } from './services/db';

function App() {
  const [currentBookId, setCurrentBookId] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const initDB = async () => {
      try {
        await db.init();
        setIsInitialized(true);
      } catch (error) {
        console.error('Failed to initialize database:', error);
      }
    };

    initDB();
  }, []);

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-xl text-gray-600">初期化中...</div>
      </div>
    );
  }

  if (currentBookId) {
    return (
      <Reader
        bookId={currentBookId}
        onClose={() => setCurrentBookId(null)}
      />
    );
  }

  return <Library onOpenBook={setCurrentBookId} />;
}

export default App;
