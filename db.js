/**
 * db.js - IndexedDB Helper for Photobooth App
 * Storing large photos (including multi-photo strips) as base64 URLs locally.
 */

const DB_NAME = 'PhotoboothDB';
const DB_VERSION = 1;
const STORE_NAME = 'photos';

let dbInstance = null;

/**
 * Initializes the IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
export function initDB() {
    if (dbInstance) return Promise.resolve(dbInstance);

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
            }
        };

        request.onsuccess = (event) => {
            dbInstance = event.target.result;
            resolve(dbInstance);
        };

        request.onerror = (event) => {
            console.error('IndexedDB initialization failed:', event.target.error);
            reject(event.target.error);
        };
    });
}

/**
 * Saves a photo record to IndexedDB.
 * @param {Object} photoData - { image: string (base64 dataurl), ratio: string, timestamp: Date }
 * @returns {Promise<number>} - Inserted ID
 */
export async function savePhoto(photoData) {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        
        // Ensure timestamp exists
        const record = {
            image: photoData.image,
            ratio: photoData.ratio || '1:1',
            timestamp: photoData.timestamp || new Date().toISOString()
        };

        const request = store.add(record);

        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => reject(event.target.error);
    });
}

/**
 * Retrieves all captured photos sorted from newest to oldest.
 * @returns {Promise<Array>}
 */
export async function getAllPhotos() {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.getAll();

        request.onsuccess = () => {
            // Sort by timestamp descending (newest first)
            const photos = request.result || [];
            photos.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            resolve(photos);
        };
        request.onerror = (event) => reject(event.target.error);
    });
}

/**
 * Deletes a single photo by its ID.
 * @param {number} id 
 * @returns {Promise<void>}
 */
export async function deletePhoto(id) {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.delete(Number(id));

        request.onsuccess = () => resolve();
        request.onerror = (event) => reject(event.target.error);
    });
}

/**
 * Deletes all photos in the database.
 * @returns {Promise<void>}
 */
export async function clearAllPhotos() {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.clear();

        request.onsuccess = () => resolve();
        request.onerror = (event) => reject(event.target.error);
    });
}
