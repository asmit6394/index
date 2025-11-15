import React, { useState, useCallback, useRef } from 'react';
import { verifyInformation } from './services/geminiService';
import type { InputType, VerificationResult, Source, GroundingChunkWeb, Report } from './types';
import { Icon } from './components/Icons';
import Loader from './components/Loader';
import AuthModal from './components/AuthModal';
import CommunityFeed from './components/CommunityFeed';
import Profile from './components/Profile';
import Avatar from './components/Avatar';
import { useAuth } from './hooks/useAuth';
import { auth, db, storage } from './services/firebase';
import { signOut } from 'firebase/auth';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const App: React.FC = () => {
  const { user, loading: authLoading, error: authError } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [mainTab, setMainTab] = useState<'fact-check' | 'community' | 'profile'>('fact-check');

  const [activeTab, setActiveTab] = useState<InputType>('text');
  const [textInput, setTextInput] = useState<string>('');
  const [urlInput, setUrlInput] = useState<string>('');
  
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isReported, setIsReported] = useState(false);

  const handleSubmit = useCallback(async () => {
    let promptText = '';
    let promptType: 'text' | 'url' = 'text';

    if (activeTab === 'text' && !textInput.trim()) {
      setError('Please enter a claim to verify.');
      return;
    }
    if (activeTab === 'url' && !urlInput.trim()) {
      setError('Please enter a URL to verify.');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    setResult(null);
    setSources([]);
    setIsReported(false);

    try {
      if (activeTab === 'text') {
        promptText = textInput;
        promptType = 'text';
      } else if (activeTab === 'url') {
        promptText = urlInput;
        promptType = 'url';
      }
      
      const response = await verifyInformation(promptText, promptType);
      
      const responseText = response.text;
      const jsonMatch = responseText.match(/{[\s\S]*}/);

      if (jsonMatch && jsonMatch[0]) {
        try {
          const jsonString = jsonMatch[0];
          const parsedResult: VerificationResult = JSON.parse(jsonString);
          setResult(parsedResult);
        } catch (e) {
          console.error("Failed to parse extracted JSON:", jsonMatch[0]);
          throw new Error("The model returned a malformed JSON object.");
        }
      } else {
        console.error("No JSON object found in the response:", responseText);
        throw new Error("The model returned an invalid response format (no JSON object found).");
      }
      
      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (groundingChunks && Array.isArray(groundingChunks)) {
        const webSources = (groundingChunks as GroundingChunkWeb[])
          .filter(chunk => chunk.web && chunk.web.uri && chunk.web.title)
          .map(chunk => ({
            uri: chunk.web.uri,
            title: chunk.web.title,
          }));
        setSources(webSources);
      }

    } catch (e: unknown) {
      if (e instanceof Error) {
        setError(e.message);
      } else {
        setError("An unexpected error occurred.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, textInput, urlInput]);
  
  const handleReport = async () => {
    if (!user || !result) return;
    setIsLoading(true);
    setError(null);
    try {
        const reportData: Omit<Report, 'id' | 'createdAt' | 'imageUrl'> = {
            inputType: activeTab,
            inputValue: activeTab === 'url' ? urlInput : textInput,
            geminiResult: result,
            sources: sources,
            reporterId: user.uid,
            reporterEmail: user.email || 'anonymous',
            reporterPhotoURL: user.photoURL,
            votes: {},
        };

        await addDoc(collection(db, 'reports'), {
            ...reportData,
            createdAt: serverTimestamp(),
        });
        setIsReported(true);

    } catch (e) {
        if (e instanceof Error) setError(e.message);
        else setError("Failed to submit report.");
    } finally {
        setIsLoading(false);
    }
  };


  const resetState = () => {
    setActiveTab('text');
    setTextInput('');
    setUrlInput('');
    setResult(null);
    setSources([]);
    setError(null);
    setIsLoading(false);
    setIsReported(false);
  };
  
  const getVerdictColor = (verdict?: VerificationResult['verdict']) => {
    switch (verdict) {
      case 'Likely True': return 'bg-green-500/20 text-green-300 border-green-500/30';
      case 'Likely False': return 'bg-red-500/20 text-red-300 border-red-500/30';
      case 'Misleading': return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
      case 'Uncertain / Mixed': return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
      case 'No Consensus': return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
      default: return 'bg-gray-500/20 text-gray-300 border-gray-500/30';
    }
  };

  const renderInputArea = () => {
    switch (activeTab) {
      case 'text':
        return (
          <textarea
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Enter a statement or claim to fact-check..."
            className="w-full h-32 p-4 bg-gray-900/50 border border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-white placeholder-gray-400"
          />
        );
      case 'url':
        return (
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.com/article"
            className="w-full p-4 bg-gray-900/50 border border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors text-white placeholder-gray-400"
          />
        );
    }
  };

  const renderFactCheck = () => (
    <>
      <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-lg p-6 space-y-6">
          <div className="flex justify-center space-x-2 bg-gray-900/60 p-1.5 rounded-lg">
            {(['text', 'url'] as InputType[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center space-x-2 px-4 py-2 text-sm font-medium rounded-md transition-colors w-full justify-center ${
                  activeTab === tab ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'
                }`}
              >
                <Icon type={tab} className="w-5 h-5" />
                <span className="capitalize">{tab}</span>
              </button>
            ))}
          </div>

          <div>{renderInputArea()}</div>

          <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={handleSubmit}
                disabled={isLoading}
                className="w-full flex justify-center items-center gap-2 bg-gradient-to-r from-blue-600 to-teal-500 text-white font-bold py-3 px-6 rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
              >
                <Icon type="sparkles" className="w-5 h-5"/>
                {isLoading ? 'Verifying...' : 'Verify'}
              </button>
              {(result || isLoading || error) && (
                <button
                    onClick={resetState}
                    disabled={isLoading}
                    className="w-full sm:w-auto bg-gray-700 hover:bg-gray-600 text-white font-bold py-3 px-6 rounded-lg transition-colors disabled:opacity-50"
                    >
                    Clear
                </button>
              )}
          </div>
        </div>

        {/* Output Section */}
        <div className="min-h-[10rem]">
            {isLoading && <Loader />}
            {error && <div className="bg-red-500/20 border border-red-500/30 text-red-300 p-4 rounded-lg">{error}</div>}
            
            {result && (
                <div className="space-y-6 bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl shadow-lg p-6 animate-fade-in">
                    <div>
                        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Verdict</h2>
                        <div className={`inline-block px-4 py-2 rounded-lg border text-lg font-bold ${getVerdictColor(result.verdict)}`}>
                            {result.verdict}
                        </div>
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">Explanation</h2>
                        <p className="text-gray-200 leading-relaxed">{result.explanation}</p>
                    </div>

                    {sources.length > 0 && (
                        <div>
                             <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">Sources Found</h2>
                             <div className="space-y-3">
                                {sources.map((source, index) => (
                                    <a href={source.uri} key={index} target="_blank" rel="noopener noreferrer"
                                     className="flex items-start gap-3 p-3 bg-gray-800/50 rounded-lg hover:bg-gray-700/70 transition-colors">
                                        <Icon type="link" className="w-5 h-5 text-blue-400 flex-shrink-0 mt-1" />
                                        <div className="flex-1">
                                            <p className="font-semibold text-blue-300 break-words">{source.title}</p>
                                            <p className="text-xs text-gray-400 break-all">{source.uri}</p>
                                        </div>
                                    </a>
                                ))}
                             </div>
                        </div>
                    )}

                    {user && !isReported && (
                        <div className="pt-4 border-t border-white/10">
                            <button onClick={handleReport} disabled={isLoading} className="w-full bg-teal-600 hover:bg-teal-500 text-white font-bold py-3 px-6 rounded-lg transition-colors disabled:opacity-50">
                                {isLoading ? 'Submitting...' : 'Report to Community'}
                            </button>
                        </div>
                    )}
                    {isReported && (
                        <p className="text-center text-green-400 font-semibold pt-4 border-t border-white/10">Successfully reported to the community!</p>
                    )}
                    {!user && (
                         <div className="pt-4 border-t border-white/10 text-center">
                            <p className="text-gray-400 text-sm">
                                <button onClick={() => setIsAuthModalOpen(true)} className="text-blue-400 hover:underline font-semibold">Log in</button> to report this finding to the community.
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    </>
  );
  
  const renderContent = () => {
    switch(mainTab) {
        case 'fact-check':
            return renderFactCheck();
        case 'community':
            return <CommunityFeed />;
        case 'profile':
            return <Profile />;
        default:
            return null;
    }
  }

  return (
    <>
    <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-800 to-blue-900 text-white font-sans flex flex-col items-center p-4 sm:p-6 md:p-8">
      
      <div className="w-full max-w-3xl mx-auto">
        {authError && (
          <div className="w-full mb-6 p-4 bg-red-900/40 border border-red-700/50 rounded-2xl text-red-300 text-center shadow-lg">
            <p className="font-bold text-lg">Configuration Error!</p>
            <p className="text-sm mt-1">{authError}</p>
          </div>
        )}
        <main className="space-y-8">
          {/* Header */}
          <header className="text-center relative h-10">
              <div className="flex justify-center items-center h-full">
                  <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-teal-300">
                      Veritas AI
                  </h1>
                  <p className="mt-2 text-lg text-gray-300 sr-only">Your AI-Powered Fact-Checking Assistant</p>
              </div>
              <div className="absolute top-0 right-0 h-full flex items-center">
                  {authLoading ? <div className="w-10 h-10"></div> : user ? (
                      <div className="flex items-center gap-3">
                          <Avatar user={user} size="md" />
                          <button onClick={() => signOut(auth)} className="bg-gray-700/50 hover:bg-gray-600/50 text-white font-bold py-2 px-4 rounded-lg text-sm transition-colors">
                              Logout
                          </button>
                      </div>
                  ) : (
                      <button onClick={() => setIsAuthModalOpen(true)} className="bg-blue-600/80 hover:bg-blue-500/80 text-white font-bold py-2 px-4 rounded-lg text-sm transition-colors">
                          Login
                      </button>
                  )}
              </div>
          </header>

          {/* Main Tabs */}
          <div className="flex justify-center space-x-2 bg-gray-900/60 p-1.5 rounded-lg">
              <button onClick={() => setMainTab('fact-check')} className={`px-4 py-2 text-sm sm:text-base font-medium rounded-md transition-colors w-full justify-center ${mainTab === 'fact-check' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'}`}>
                  Fact-Check
              </button>
              <button onClick={() => setMainTab('community')} className={`px-4 py-2 text-sm sm:text-base font-medium rounded-md transition-colors w-full justify-center ${mainTab === 'community' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'}`}>
                  Community
              </button>
              {user && (
                  <button onClick={() => setMainTab('profile')} className={`px-4 py-2 text-sm sm:text-base font-medium rounded-md transition-colors w-full justify-center ${mainTab === 'profile' ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-white/10'}`}>
                      Profile
                  </button>
              )}
          </div>

          {renderContent()}
          
        </main>
      </div>
    </div>
    </>
  );
};

export default App;