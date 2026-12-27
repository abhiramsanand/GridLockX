import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/** Admin access for the integration tests only; index.ts never imports this. Refuses to touch a real project. */
export function adminDb(projectId: string): Firestore {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run this through the Firebase emulators.');
  return getFirestore(initializeApp({ projectId }, 'tests'));
}
