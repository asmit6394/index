import { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, db } from '../services/firebase';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import type { AppUser } from '../types';

export const useAuth = () => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Listen for authentication state changes
    const unsubscribeAuth = onAuthStateChanged(auth, (authUser: User | null) => {
      setError(null); // Reset error on auth change
      if (authUser) {
        // User is signed in, now listen for their profile document
        const userDocRef = doc(db, 'users', authUser.uid);
        
        const unsubscribeFirestore = onSnapshot(userDocRef, (docSnap) => {
          if (docSnap.exists()) {
            // User profile exists, merge auth and firestore data
            const firestoreData = docSnap.data();
            setUser({
              uid: authUser.uid,
              email: authUser.email,
              photoURL: firestoreData.photoURL || null,
            });
          } else {
            // Profile doesn't exist, create it. This handles users who signed up before profiles were a feature.
            setDoc(userDocRef, { 
              email: authUser.email,
              createdAt: serverTimestamp(),
              photoURL: authUser.photoURL || null,
             }).catch(console.error);
            // Set user state with basic info until the new doc snapshot is received
            setUser({
              uid: authUser.uid,
              email: authUser.email,
              photoURL: authUser.photoURL || null,
            });
          }
          setLoading(false);
        }, (error) => {
            console.error("Error fetching user profile:", error.message);
            if (error.code === 'permission-denied') {
                setError("Permission Denied: Your Firestore security rules are blocking access to user profiles. To fix this, go to your Firebase Console -> Firestore -> Rules and add this rule inside the 'documents' match block: 'match /users/{userId} { allow read, write: if request.auth.uid == userId; }'");
            } else {
                setError("An error occurred while fetching your user profile.");
            }
            setLoading(false);
        });

        // Return cleanup function for the firestore listener
        return () => unsubscribeFirestore();

      } else {
        // User is signed out
        setUser(null);
        setLoading(false);
      }
    });

    // Return cleanup function for the auth listener
    return () => unsubscribeAuth();
  }, []);

  return { user, loading, error };
};