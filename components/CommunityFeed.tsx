import React, { useState, useEffect, useMemo, useRef } from 'react';
import { collection, query, onSnapshot, doc, updateDoc, serverTimestamp, orderBy, addDoc, deleteDoc, increment } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../services/firebase';
import { useAuth } from '../hooks/useAuth';
import type { Report, AppUser, Post, FeedItem, Comment } from '../types';
import { Icon } from './Icons';
import Loader from './Loader';
import Avatar from './Avatar';

const getVerdictColor = (verdict?: Report['geminiResult']['verdict']) => {
    switch (verdict) {
      case 'Likely True': return 'bg-green-500/20 text-green-300 border-green-500/30';
      case 'Likely False': return 'bg-red-500/20 text-red-300 border-red-500/30';
      case 'Misleading': return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
      case 'Uncertain / Mixed': return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'No Consensus': return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
      default: return 'bg-gray-500/20 text-gray-300 border-gray-500/30';
    }
};

// FIX: Export ReportCard so it can be imported by other components.
export const ReportCard: React.FC<{ 
    report: Report, 
    onVote: (reportId: string, vote: 'true' | 'false') => void, 
    currentUserId?: string,
    showDelete?: boolean,
    onDelete?: (report: Report) => void,
}> = ({ report, onVote, currentUserId, showDelete = false, onDelete }) => {
    const trueVotes = Object.values(report.votes).filter(v => v === 'true').length;
    const falseVotes = Object.values(report.votes).filter(v => v === 'false').length;
    const totalVotes = trueVotes + falseVotes;
    const truePercentage = totalVotes > 0 ? (trueVotes / totalVotes) * 100 : 0;
    const falsePercentage = totalVotes > 0 ? (falseVotes / totalVotes) * 100 : 0;
    const userVote = currentUserId ? report.votes[currentUserId] : undefined;
    
    // Construct a partial user object for the Avatar component
    const reporterUser = {
        email: report.reporterEmail,
        photoURL: report.reporterPhotoURL
    };

    return (
        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-lg p-6 space-y-4">
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    <Avatar user={reporterUser} size="sm" />
                    <div>
                        <p className="text-sm text-gray-300 font-semibold">{report.reporterEmail}</p>
                        <p className="text-xs text-gray-400">{report.createdAt ? new Date(report.createdAt.seconds * 1000).toLocaleString() : 'Just now'}</p>
                    </div>
                </div>
                 <div className={`inline-block px-3 py-1 rounded-lg border text-sm font-bold ${getVerdictColor(report.geminiResult.verdict)}`}>
                    AI Verdict: {report.geminiResult.verdict}
                </div>
            </div>
            
            {report.imageUrl && <img src={report.imageUrl} alt="Reported image" className="max-h-60 w-auto object-contain rounded-md mx-auto" />}

            <blockquote className="border-l-4 border-blue-500 pl-4 py-2 bg-gray-800/30 rounded-r-lg">
                <p className="text-gray-200 italic">&quot;{report.inputValue}&quot;</p>
            </blockquote>

            <div>
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">AI Explanation</h3>
                <p className="text-gray-300 text-sm leading-relaxed">{report.geminiResult.explanation}</p>
            </div>
            
            {/* Community Verdict */}
            <div>
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Community Verdict ({totalVotes} votes)</h3>
                <div className="space-y-2">
                    <div className="w-full bg-gray-700 rounded-full h-2.5">
                        <div className="bg-green-500 h-2.5 rounded-full" style={{ width: `${truePercentage}%` }}></div>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2.5">
                        <div className="bg-red-500 h-2.5 rounded-full" style={{ width: `${falsePercentage}%` }}></div>
                    </div>
                </div>
            </div>

            {/* Voting buttons */}
            <div className="flex items-center gap-4 pt-2">
                <div className="flex-1 flex gap-4">
                    <button 
                        disabled={!currentUserId}
                        onClick={() => onVote(report.id, 'true')}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors text-sm font-semibold border ${userVote === 'true' ? 'bg-green-500/30 border-green-500' : 'bg-gray-700/50 border-gray-600 hover:bg-green-500/20 hover:border-green-500/50'} disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <Icon type="thumb-up" className="w-4 h-4" /> Likely True ({trueVotes})
                    </button>
                    <button
                        disabled={!currentUserId}
                        onClick={() => onVote(report.id, 'false')}
                        className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors text-sm font-semibold border ${userVote === 'false' ? 'bg-red-500/30 border-red-500' : 'bg-gray-700/50 border-gray-600 hover:bg-red-500/20 hover:border-red-500/50'} disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <Icon type="thumb-down" className="w-4 h-4" /> Likely False ({falseVotes})
                    </button>
                </div>
                {showDelete && onDelete && (
                     <button
                        onClick={() => onDelete(report)}
                        className="p-2 rounded-lg bg-gray-700/50 border border-gray-600 hover:bg-red-500/20 hover:border-red-500/50 text-red-400 transition-colors"
                        aria-label="Delete report"
                    >
                        <Icon type="trash" className="w-5 h-5" />
                    </button>
                )}
            </div>
            {!currentUserId && <p className="text-xs text-center text-gray-400 pt-2">Please log in to vote.</p>}

            {report.sources.length > 0 && (
                <div>
                    <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mt-4 mb-2">Sources</h3>
                     <div className="space-y-2 max-h-32 overflow-y-auto">
                        {report.sources.map((source, index) => (
                            <a href={source.uri} key={index} target="_blank" rel="noopener noreferrer"
                             className="flex items-start gap-2 p-2 bg-gray-800/50 rounded-lg hover:bg-gray-700/70 transition-colors text-xs">
                                <Icon type="link" className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
                                <span className="font-semibold text-blue-300 break-words">{source.title}</span>
                            </a>
                        ))}
                     </div>
                </div>
            )}
        </div>
    )
};

const PostCard: React.FC<{
    post: Post;
    currentUserId?: string;
    onDelete: (post: Post) => void;
    onVote: (postId: string, vote: 'true' | 'false') => void;
    onCreateComment: (postId: string, content: string) => Promise<void>;
}> = ({ post, currentUserId, onDelete, onVote, onCreateComment }) => {
    const { user } = useAuth();
    const [showComments, setShowComments] = useState(false);
    const [comments, setComments] = useState<Comment[]>([]);
    const [loadingComments, setLoadingComments] = useState(false);
    const [newComment, setNewComment] = useState('');
    const [isCommenting, setIsCommenting] = useState(false);

    const authorUser = {
        email: post.authorEmail,
        photoURL: post.authorPhotoURL
    };

    const trueVotes = Object.values(post.votes || {}).filter(v => v === 'true').length;
    const falseVotes = Object.values(post.votes || {}).filter(v => v === 'false').length;
    const totalVotes = trueVotes + falseVotes;
    const truePercentage = totalVotes > 0 ? (trueVotes / totalVotes) * 100 : 0;
    const falsePercentage = totalVotes > 0 ? (falseVotes / totalVotes) * 100 : 0;
    const userVote = currentUserId ? post.votes?.[currentUserId] : undefined;

    useEffect(() => {
        if (!showComments) return;

        setLoadingComments(true);
        const commentsQuery = query(
            collection(db, 'posts', post.id, 'comments'),
            orderBy('createdAt', 'asc')
        );

        const unsubscribe = onSnapshot(commentsQuery, (snapshot) => {
            const fetchedComments: Comment[] = [];
            snapshot.forEach(doc => {
                const data = doc.data();
                if (data.createdAt) {
                    fetchedComments.push({ id: doc.id, ...data } as Comment);
                }
            });
            setComments(fetchedComments);
            setLoadingComments(false);
        }, (error) => {
            console.error("Error fetching comments:", error.message);
            setLoadingComments(false);
        });

        return () => unsubscribe();
    }, [showComments, post.id]);

    const handleCommentSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newComment.trim() || !user) return;

        setIsCommenting(true);
        try {
            await onCreateComment(post.id, newComment);
            setNewComment('');
        } catch (error) {
            console.error("Failed to post comment", error);
        } finally {
            setIsCommenting(false);
        }
    };
    
    return (
        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-lg p-6 space-y-4">
            <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                    <Avatar user={authorUser} size="sm" />
                    <div>
                        <p className="text-sm text-gray-300 font-semibold">{post.authorEmail}</p>
                        <p className="text-xs text-gray-400">{post.createdAt ? new Date(post.createdAt.seconds * 1000).toLocaleString() : 'Just now'}</p>
                    </div>
                </div>
                {currentUserId === post.authorId && (
                    <button
                        onClick={() => onDelete(post)}
                        className="p-2 rounded-lg bg-gray-700/50 border-gray-600 hover:bg-red-500/20 text-red-400 transition-colors"
                        aria-label="Delete post"
                    >
                        <Icon type="trash" className="w-5 h-5" />
                    </button>
                )}
            </div>
            {post.imageUrl && <img src={post.imageUrl} alt="Post image" className="max-h-80 w-auto object-contain rounded-lg mx-auto" />}
            <p className="text-gray-200 whitespace-pre-wrap">{post.content}</p>

            {/* Community Verdict & Voting */}
            <div className="pt-4 border-t border-white/10">
                <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Community Verdict ({totalVotes} votes)</h3>
                <div className="space-y-2">
                    <div className="w-full bg-gray-700 rounded-full h-2.5">
                        <div className="bg-green-500 h-2.5 rounded-full" style={{ width: `${truePercentage}%` }}></div>
                    </div>
                    <div className="w-full bg-gray-700 rounded-full h-2.5">
                        <div className="bg-red-500 h-2.5 rounded-full" style={{ width: `${falsePercentage}%` }}></div>
                    </div>
                </div>
                <div className="flex items-center gap-4 pt-4">
                    <div className="flex-1 flex gap-4">
                        <button 
                            disabled={!currentUserId}
                            onClick={() => onVote(post.id, 'true')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors text-sm font-semibold border ${userVote === 'true' ? 'bg-green-500/30 border-green-500' : 'bg-gray-700/50 border-gray-600 hover:bg-green-500/20 hover:border-green-500/50'} disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                           <Icon type="thumb-up" className="w-4 h-4" /> Likely True ({trueVotes})
                        </button>
                        <button
                            disabled={!currentUserId}
                            onClick={() => onVote(post.id, 'false')}
                            className={`flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-lg transition-colors text-sm font-semibold border ${userVote === 'false' ? 'bg-red-500/30 border-red-500' : 'bg-gray-700/50 border-gray-600 hover:bg-red-500/20 hover:border-red-500/50'} disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                            <Icon type="thumb-down" className="w-4 h-4" /> Likely False ({falseVotes})
                        </button>
                    </div>
                    <button onClick={() => setShowComments(!showComments)} className="flex items-center gap-2 text-gray-400 hover:text-white transition-colors text-sm font-semibold p-2 rounded-lg hover:bg-white/10">
                        <Icon type="chat" className="w-5 h-5" />
                        <span>{post.commentCount || 0}</span>
                    </button>
                </div>
            </div>
            {!currentUserId && <p className="text-xs text-center text-gray-400 pt-2">Please log in to vote or comment.</p>}
            
            {showComments && (
                <div className="pt-4 mt-4 border-t border-white/10 space-y-4">
                    {user && (
                        <form onSubmit={handleCommentSubmit} className="flex items-start gap-3">
                            <Avatar user={user} size="sm" />
                            <div className="flex-1">
                                <textarea
                                    value={newComment}
                                    onChange={(e) => setNewComment(e.target.value)}
                                    placeholder="Add a comment..."
                                    className="w-full p-2 bg-gray-700/50 border border-gray-600 rounded-lg focus:ring-1 focus:ring-blue-500 transition-colors text-white text-sm"
                                    rows={2}
                                />
                                <div className="flex justify-end mt-2">
                                <button type="submit" disabled={isCommenting || !newComment.trim()} className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-1 px-4 rounded-lg text-xs transition-colors disabled:opacity-50">
                                    {isCommenting ? 'Posting...' : 'Post Comment'}
                                </button>
                                </div>
                            </div>
                        </form>
                    )}
                    <div className="space-y-3">
                        {loadingComments && <p className="text-gray-400 text-sm">Loading comments...</p>}
                        {!loadingComments && comments.length === 0 && <p className="text-gray-400 text-sm">No comments yet.</p>}
                        {comments.map(comment => (
                            <div key={comment.id} className="flex items-start gap-3">
                                <Avatar user={{ email: comment.authorEmail, photoURL: comment.authorPhotoURL }} size="sm" />
                                <div className="flex-1 bg-gray-700/30 p-2 rounded-lg">
                                    <div className="flex items-center gap-2">
                                        <p className="font-semibold text-gray-200 text-sm">{comment.authorEmail}</p>
                                        <p className="text-xs text-gray-400">{new Date(comment.createdAt.seconds * 1000).toLocaleString()}</p>
                                    </div>
                                    <p className="text-gray-300 text-sm mt-1 whitespace-pre-wrap">{comment.content}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};


const CommunityFeed: React.FC = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const [sortBy, setSortBy] = useState<'createdAt' | 'votes'>('createdAt');

  const [postContent, setPostContent] = useState('');
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState<string | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (querySnapshot) => {
        const reportsData: Report[] = [];
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          if (data.createdAt) {
            reportsData.push({ id: doc.id, ...data } as Report);
          }
        });
        setReports(reportsData);
        setLoading(false);
        setError(null);
      },
      (err: any) => {
        console.error("Firestore Error:", err.message);
        if (err.code === 'permission-denied') {
            setError("Error: Permission Denied. The database security rules are blocking access. Please update your Firestore rules in the Firebase console to allow read access to the 'reports' collection.");
        } else if (err.code === 'unavailable') {
            setError("Network Error: Could not connect to the database. Please check your internet connection. The app may be running in offline mode.");
        } else {
            setError("An error occurred while fetching community reports.");
        }
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
        const postsData: Post[] = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.createdAt) {
                postsData.push({ id: doc.id, ...data } as Post);
            }
        });
        setPosts(postsData);
    }, (err) => {
        console.error("Error fetching posts:", err.message);
    });
    return () => unsubscribe();
  }, []);

  const sortedFeedItems = useMemo(() => {
    const combined: FeedItem[] = [...reports, ...posts];
    
    if (sortBy === 'votes') {
      const getScore = (item: FeedItem) => Object.keys(item.votes || {}).length;
      return combined.sort((a, b) => getScore(b) - getScore(a));
    }
    
    return combined.sort((a, b) => b.createdAt.seconds - a.createdAt.seconds);
  }, [reports, posts, sortBy]);

  const handleVote = async (reportId: string, vote: 'true' | 'false') => {
    if (!user) return;
    const reportRef = doc(db, 'reports', reportId);
    const report = reports.find(r => r.id === reportId);
    if (!report) return;

    const newVotes = { ...report.votes };
    if (newVotes[user.uid] === vote) {
      delete newVotes[user.uid];
    } else {
      newVotes[user.uid] = vote;
    }

    await updateDoc(reportRef, { votes: newVotes });
  };
  
  const handlePostVote = async (postId: string, vote: 'true' | 'false') => {
    if (!user) return;
    const postRef = doc(db, 'posts', postId);
    const post = posts.find(p => p.id === postId);
    if (!post) return;

    const newVotes = { ...(post.votes || {}) };
    if (newVotes[user.uid] === vote) {
        delete newVotes[user.uid];
    } else {
        newVotes[user.uid] = vote;
    }

    await updateDoc(postRef, { votes: newVotes });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        setPostImage(file);
        setPostImagePreview(URL.createObjectURL(file));
    }
  };
  
  const removeImage = () => {
    setPostImage(null);
    setPostImagePreview(null);
    if(fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!postContent.trim() && !postImage)) return;
    setIsPosting(true);
    
    try {
        let imageUrl: string | undefined = undefined;
        let imagePath: string | undefined = undefined;

        if (postImage) {
            const filePath = `posts/${user.uid}/${Date.now()}-${postImage.name}`;
            const storageRef = ref(storage, filePath);
            await uploadBytes(storageRef, postImage);
            imageUrl = await getDownloadURL(storageRef);
            imagePath = filePath;
        }

        await addDoc(collection(db, 'posts'), {
            content: postContent,
            authorId: user.uid,
            authorEmail: user.email,
            authorPhotoURL: user.photoURL,
            createdAt: serverTimestamp(),
            imageUrl,
            imagePath,
            votes: {},
            commentCount: 0,
        });
        setPostContent('');
        removeImage();
    } catch (err) {
        console.error("Error creating post:", err);
    } finally {
        setIsPosting(false);
    }
  };

  const handleDeletePost = async (post: Post) => {
    if (window.confirm("Are you sure you want to delete this post? This action cannot be undone.")) {
        try {
            if (post.imagePath) {
                const imageRef = ref(storage, post.imagePath);
                await deleteObject(imageRef);
            }
            await deleteDoc(doc(db, 'posts', post.id));
        } catch (err) {
            console.error("Error deleting post:", err);
        }
    }
  };

  const handleCreateComment = async (postId: string, content: string) => {
    if (!user) return;
    const commentsRef = collection(db, 'posts', postId, 'comments');
    await addDoc(commentsRef, {
        postId,
        content,
        authorId: user.uid,
        authorEmail: user.email,
        authorPhotoURL: user.photoURL,
        createdAt: serverTimestamp(),
    });

    const postRef = doc(db, 'posts', postId);
    await updateDoc(postRef, {
        commentCount: increment(1)
    });
};

  if (loading) return <Loader />;

  if (error) {
    return (
        <div className="text-center py-10 px-6 bg-red-900/40 border border-red-700/50 rounded-2xl">
            <h3 className="text-xl font-semibold text-red-300">Failed to Load Community Reports</h3>
            <p className="text-red-400 mt-2 max-w-lg mx-auto text-sm">{error}</p>
        </div>
    );
  }

  return (
    <div className="space-y-8">
        <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300">Community Feed</h2>
            <div className="flex items-center gap-2 bg-gray-900/60 p-1.5 rounded-lg text-sm">
                <button onClick={() => setSortBy('createdAt')} className={`px-3 py-1 rounded-md ${sortBy === 'createdAt' ? 'bg-blue-600' : 'hover:bg-white/10'}`}>Recent</button>
                <button onClick={() => setSortBy('votes')} className={`px-3 py-1 rounded-md ${sortBy === 'votes' ? 'bg-blue-600' : 'hover:bg-white/10'}`}>Trending</button>
            </div>
        </div>

        {user && (
            <form onSubmit={handleCreatePost} className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-start gap-4">
                <Avatar user={user} size="sm" className="mt-2"/>
                <div className="flex-1 space-y-2">
                    <textarea 
                        value={postContent}
                        onChange={(e) => setPostContent(e.target.value)}
                        placeholder="Share your thoughts or ask a question..."
                        className="w-full h-24 p-2 bg-transparent rounded-lg focus:ring-1 focus:ring-blue-500 transition-colors text-white placeholder-gray-400 resize-none"
                    />
                     {postImagePreview && (
                        <div className="relative w-32 h-32">
                            <img src={postImagePreview} alt="Preview" className="w-full h-full object-cover rounded-lg" />
                            <button onClick={removeImage} className="absolute -top-2 -right-2 bg-gray-800 rounded-full p-1 text-white hover:bg-gray-700">
                                <Icon type="x" className="w-4 h-4" />
                            </button>
                        </div>
                    )}
                    <div className="flex justify-between items-center">
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="text-gray-400 hover:text-blue-400 p-2 rounded-full hover:bg-white/10 transition-colors">
                            <Icon type="camera" className="w-6 h-6" />
                        </button>
                        <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />
                        
                        <button type="submit" disabled={isPosting || (!postContent.trim() && !postImage)} className="bg-blue-600 hover:bg-blue-500 text-white font-bold py-2 px-5 rounded-lg text-sm transition-colors disabled:opacity-50">
                            {isPosting ? 'Posting...' : 'Post'}
                        </button>
                    </div>
                </div>
            </form>
        )}

      {sortedFeedItems.length > 0 ? (
        <div className="space-y-6">
          {sortedFeedItems.map(item => {
             if ('geminiResult' in item) { // Type guard for Report
                return <ReportCard key={`report-${item.id}`} report={item} onVote={handleVote} currentUserId={user?.uid} />;
            } else { // It's a Post
                return <PostCard key={`post-${item.id}`} post={item} onDelete={handleDeletePost} onVote={handlePostVote} onCreateComment={handleCreateComment} currentUserId={user?.uid} />;
            }
          })}
        </div>
      ) : (
        <div className="text-center py-16 bg-white/5 border border-white/10 rounded-2xl">
            <h3 className="text-xl font-semibold text-gray-300">The Feed is Empty</h3>
            <p className="text-gray-400 mt-2">Be the first to submit a fact-check or post to the community!</p>
        </div>
      )}
    </div>
  );
};

export default CommunityFeed;