import React, { useState, useEffect, useRef } from 'react';
import { collection, query, where, onSnapshot, orderBy, updateDoc, doc, deleteDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../services/firebase';
import { useAuth } from '../hooks/useAuth';
import type { Report } from '../types';
import Loader from './Loader';
import { ReportCard } from './CommunityFeed'; // Reusing ReportCard and logic
import Avatar from './Avatar';

const Profile: React.FC = () => {
  const { user } = useAuth();
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null); // Clear error on user change/reload
    const q = query(
        collection(db, 'reports'), 
        where('reporterId', '==', user.uid),
        orderBy('createdAt', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const reportsData: Report[] = [];
        querySnapshot.forEach((doc) => {
            const data = doc.data();
            // Add a guard to ensure createdAt exists. This handles latency compensation
            // where the server timestamp is not yet available on the client.
            if (data.createdAt) {
                reportsData.push({ id: doc.id, ...data } as Report);
            }
        });
        setMyReports(reportsData);
        setLoading(false);
        setError(null); // Clear error on success
    }, (err: any) => {
        console.error("Error fetching user reports:", err.message);
        if (err.code === 'failed-precondition') {
            if (err.message && err.message.includes('currently building')) {
                setError("Database is optimizing: The required index for your reports is currently building. This is a one-time process and usually takes a few minutes. The page will update automatically once ready.");
            } else {
                setError("Database Index Required: Your query needs a composite index. Please check the browser's developer console for a direct link to create it in your Firebase project.");
            }
        } else if (err.code === 'unavailable') {
            setError("Network Error: Could not connect to the database to fetch your reports. Please check your internet connection.");
        } else {
            setError("Failed to load your reports.");
        }
        setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    setUploading(true);
    setError(null);
    
    try {
        const storageRef = ref(storage, `profile-pictures/${user.uid}`);
        await uploadBytes(storageRef, file);
        const photoURL = await getDownloadURL(storageRef);
        
        const userDocRef = doc(db, 'users', user.uid);
        await updateDoc(userDocRef, { photoURL });

    } catch (err: any) {
        console.error("Error uploading profile picture:", err.message);
        setError("Failed to upload image. Please try again.");
    } finally {
        setUploading(false);
    }
  };

  const handleDeleteReport = async (reportToDelete: Report) => {
    if (!reportToDelete) return;

    if (window.confirm("Are you sure you want to delete this report? This action cannot be undone.")) {
        setError(null); // Clear previous errors
        try {
            // Delete Firestore document
            await deleteDoc(doc(db, 'reports', reportToDelete.id));

            // If there's an image URL, delete from Storage
            if (reportToDelete.imageUrl) {
                const imageRef = ref(storage, reportToDelete.imageUrl);
                await deleteObject(imageRef);
            }
        } catch (err: any) {
            console.error("Error deleting report:", err);
            if (err.code === 'permission-denied') {
                 setError("Permission Denied: Your security rules are blocking this deletion. Please update your Firestore rules to allow users to delete their own reports.");
            } else {
                setError("Failed to delete report. Please try again.");
            }
        }
    }
  };


  if (!user) {
    return (
        <div className="text-center py-16 bg-white/5 border border-white/10 rounded-2xl">
            <h3 className="text-xl font-semibold text-gray-300">Please Log In</h3>
            <p className="text-gray-400 mt-2">Log in to view your profile and report history.</p>
        </div>
    );
  }

  return (
    <div className="space-y-8">
        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-lg p-6 flex flex-col sm:flex-row items-center gap-6">
            <div className="relative">
                <Avatar user={user} size="lg" />
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="absolute -bottom-2 -right-2 bg-blue-600 hover:bg-blue-500 rounded-full p-2 text-white transition-transform transform hover:scale-110 disabled:opacity-50 disabled:cursor-wait"
                    aria-label="Change profile picture"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M17.414 2.586a2 2 0 00-2.828 0L7 10.172V13h2.828l7.586-7.586a2 2 0 000-2.828z" />
                        <path fillRule="evenodd" d="M2 6a2 2 0 012-2h4a1 1 0 010 2H4v10h10v-4a1 1 0 112 0v4a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" clipRule="evenodd" />
                    </svg>
                </button>
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    className="hidden" 
                    accept="image/png, image/jpeg"
                    onChange={handleFileChange}
                />
            </div>
            <div className="text-center sm:text-left">
                <h2 className="text-2xl font-bold">{user.email}</h2>
                <p className="text-gray-400">{myReports.length} reports submitted</p>
                {uploading && <p className="text-blue-400 mt-2">Uploading...</p>}
            </div>
        </div>
        
        {error && (
            <div className="p-4 bg-red-900/40 border border-red-700/50 rounded-2xl text-red-300 text-center shadow-lg">
                <p className="font-bold">Error</p>
                <p className="text-sm mt-1">{error}</p>
            </div>
        )}

        <div>
            <h3 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300 mb-4">My Reports</h3>
            {loading && <Loader />}
            
            {!loading && myReports.length === 0 && (
                 <div className="text-center py-16 bg-white/5 border border-white/10 rounded-2xl">
                    <h3 className="text-xl font-semibold text-gray-300">No Reports Submitted</h3>
                    <p className="text-gray-400 mt-2">Your submitted reports will appear here.</p>
                </div>
            )}
            {!loading && myReports.length > 0 && (
                <div className="space-y-6">
                    {myReports.map(report => (
                       <ReportCard 
                            key={report.id} 
                            report={report} 
                            onVote={()=>{}} 
                            currentUserId={user.uid}
                            showDelete={true}
                            onDelete={handleDeleteReport}
                        />
                    ))}
                </div>
            )}
        </div>

    </div>
  );
};

export default Profile;