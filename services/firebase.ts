import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration from user prompt
const firebaseConfig = {
  apiKey: "AIzaSyCix_1SM4dEbQ1D8ZkOqb8eP3FjBig5Xww",
  authDomain: "truthline-b2cd1.firebaseapp.com",
  projectId: "truthline-b2cd1",
  storageBucket: "truthline-b2cd1.firebasestorage.app",
  messagingSenderId: "557521792990",
  appId: "1:557521792990:web:0e855f2ef229c491e1f74f"
};


// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;