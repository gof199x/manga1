
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { ConfigPanel } from './components/ConfigPanel';
import { ScriptTable } from './components/ScriptTable';
import { ImageTranslationPanel } from './components/ImageTranslationPanel';
import { StoryAnalysisPanel } from './components/StoryAnalysisPanel';
import { GuidePanel } from './components/GuidePanel';
import { simpleParseScript, translateScriptBatchStream, polishScriptBatchStream, retranslateSingleLine } from './services/geminiService';
import { logActionToDiscord, logErrorToDiscord } from './services/loggingService';
import { Character, RelationshipDef, HonorificDef, ProjectSettings, ScriptLine, TranslationStatus, FullScriptData } from './types';

// Initial Defaults
const DEFAULT_SETTINGS: ProjectSettings = {
  genre: 'Đời thường',
  tone: 'mượt mà, dễ hiểu',
  context: '',
  requirements: 'Giữ nguyên văn phong gốc, chú ý đại từ nhân xưng.',
  validExpressions: [
    'Nghĩ thầm',
    'Giữ nguyên',
    'Hoảng hốt',
    'Buồn bã',
    'Vui mừng',
    'Hét',
    'Khóc',
    'Tức giận'
  ],
};

const LoadingOverlay = ({ status, progress, total }: { status: TranslationStatus, progress: number, total: number }) => {
  if (status === TranslationStatus.IDLE || status === TranslationStatus.COMPLETED || status === TranslationStatus.ERROR) return null;

  let text = "Đang xử lý...";
  if (status === TranslationStatus.PARSING) text = "Đang đọc tập tin...";
  if (status === TranslationStatus.TRANSLATING) text = "Đang dịch...";
  if (status === TranslationStatus.POLISHING) text = "Đang trau chuốt câu từ...";
  if (status === TranslationStatus.RETRANSLATING) text = "Đang dịch lại dòng này...";

  const percentage = total > 0 ? Math.round((progress / total) * 100) : 0;
  
  const showProgressBar = status === TranslationStatus.TRANSLATING || status === TranslationStatus.POLISHING;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[200] flex items-center justify-center flex-col gap-4">
      <div className="bg-white p-8 rounded-2xl shadow-2xl flex flex-col items-center max-w-md w-[90%] text-center">
        <div className="w-full mb-4 flex flex-col items-center">
             <div className="w-16 h-16 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-4"></div>
             
             {showProgressBar && (
                <>
                    <div className="w-full bg-slate-200 rounded-full h-2.5 mb-2 overflow-hidden">
                        <div 
                            className="bg-indigo-600 h-2.5 rounded-full transition-all duration-300 ease-out" 
                            style={{ width: `${percentage}%` }}
                        ></div>
                    </div>
                    <span className="text-sm font-bold text-indigo-700">{percentage}% ({progress}/{total} câu)</span>
                </>
             )}
        </div>

        <h3 className="text-xl font-bold text-slate-800 mb-2">{text}</h3>
        <p className="text-slate-500 text-sm">Vui lòng đợi, AI đang làm việc.</p>
        
        {status === TranslationStatus.TRANSLATING && (
          <div className="mt-4 px-4 py-2 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-medium">
             Bước 1/2: Dịch thô và phân tích ngữ cảnh
          </div>
        )}
        {status === TranslationStatus.POLISHING && (
          <div className="mt-4 px-4 py-2 bg-purple-50 text-purple-700 rounded-lg text-xs font-medium">
             Bước 2/2: Kiểm tra xưng hô nghiêm ngặt và trau chuốt văn phong
          </div>
        )}
      </div>
    </div>
  );
};

// Helper Component for Mobile Tabs
const MobileTabBtn = ({ active, icon, label, onClick }: { active: boolean, icon: React.ReactNode, label: string, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={`flex-1 py-2 flex flex-col items-center justify-center gap-1 transition-colors border-b-2 ${
      active 
      ? 'border-indigo-500 text-indigo-400 bg-slate-800' 
      : 'border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
    }`}
  >
    {icon}
    <span className="text-[10px] font-bold uppercase tracking-wide">{label}</span>
  </button>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<'editor' | 'image' | 'analysis' | 'guide'>('editor');
  
  const [status, setStatus] = useState<TranslationStatus>(TranslationStatus.IDLE);
  const [lines, setLines] = useState<ScriptLine[]>([]);
  const [processedCount, setProcessedCount] = useState(0);
  const [isTableExpanded, setIsTableExpanded] = useState(false);
  const [isMobileConfigOpen, setIsMobileConfigOpen] = useState(false);
  const [showFileMenu, setShowFileMenu] = useState(false); // State for Mobile File Menu
  
  const [characters, setCharacters] = useState<Character[]>([]);
  const [relationships, setRelationships] = useState<RelationshipDef[]>([]);
  const [honorifics, setHonorifics] = useState<HonorificDef[]>([]);
  const [settings, setSettings] = useState<ProjectSettings>(DEFAULT_SETTINGS);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  const translationListRef = useRef<HTMLDivElement>(null);

  // --- FILE HANDLERS ---

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setShowFileMenu(false); // Close menu on selection
    setErrorMsg(null);
    setStatus(TranslationStatus.PARSING);
    
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;

        // Parsing logic
        const parsedData = simpleParseScript(text);
        
        const formattedLines: ScriptLine[] = parsedData.map((item, index) => ({
          id: `line-${Date.now()}-${index}`,
          stt: index + 1,
          character: '', 
          speakingTo: '', 
          expression: '', 
          originalText: item.originalText,
          literalTranslation: '',
          polishedTranslation: ''
        }));

        setLines(formattedLines);
        setStatus(TranslationStatus.IDLE);

        // Log AFTER parsing to get the content
        // Do NOT replace newlines to preserve formatting in Discord CodeBlock
        const preview = text.substring(0, 500); 
        logActionToDiscord("Tải lên Script", `Tên file: ${file.name}, Kích thước: ${(file.size / 1024).toFixed(2)} KB\n\nPreview:\n${preview}...`);
        
        e.target.value = '';
      } catch (err: any) {
        console.error(err);
        setErrorMsg(err.message || "Lỗi khi đọc tập tin text.");
        setStatus(TranslationStatus.ERROR);
        logErrorToDiscord("Lỗi đọc file Script", err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setShowFileMenu(false); // Close menu on selection

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const jsonStr = event.target?.result as string;
        const data: FullScriptData = JSON.parse(jsonStr);

        if (!data.settings || !data.lines) {
            throw new Error("Invalid JSON format");
        }

        setSettings(data.settings);
        setCharacters(data.characters || []);
        setRelationships(data.relationships || []);
        setHonorifics(data.honorifics || []);
        setLines(data.lines || []);
        setStatus(TranslationStatus.IDLE);

        // Log AFTER parsing
        const firstLine = data.lines?.[0]?.originalText || "";
        const preview = firstLine.substring(0, 500); // No replace
        logActionToDiscord("Mở Dự án JSON", `Tên file: ${file.name}\nSố dòng: ${data.lines.length}\n\nPreview dòng đầu:\n${preview}...`);

        e.target.value = ''; 
      } catch (err: any) {
        console.error(err);
        setErrorMsg("File dự án không hợp lệ.");
        logErrorToDiscord("Lỗi đọc file JSON", err.message);
      }
    };
    reader.readAsText(file);
  };

  const handleDownloadJson = () => {
    const data: FullScriptData = {
      settings,
      characters,
      relationships,
      honorifics,
      lines
    };
    
    logActionToDiscord("Lưu Dự án JSON", `Số dòng: ${lines.length}, Số nhân vật: ${characters.length}`);

    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manga-project-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    setShowFileMenu(false); // Close menu
  };

  const handleCopyResult = () => {
    if (lines.length === 0) return;
    
    const textToCopy = lines
        .map(l => l.polishedTranslation || l.originalText)
        .join('\n');
    
    navigator.clipboard.writeText(textToCopy).then(() => {
        alert("Đã sao chép toàn bộ văn bản dịch vào Clipboard!");
    }).catch(err => {
        console.error("Failed to copy", err);
    });
  };

  const handleReset = () => {
      if (window.confirm("Bạn có chắc muốn xóa toàn bộ dữ liệu và làm mới?")) {
          logActionToDiscord("Làm mới Dự án", "Xóa toàn bộ dữ liệu và làm mới.");

          setLines([]);
          setCharacters([]);
          setRelationships([]);
          setHonorifics([]);
          setSettings(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)));
          setStatus(TranslationStatus.IDLE);
          setErrorMsg(null);
          setIsTableExpanded(false);
          setIsMobileConfigOpen(false);
      }
  };

  // --- TRANSLATION HANDLERS ---
  
  const handleTranslate = async () => {
    if (lines.length === 0) return;
    setStatus(TranslationStatus.TRANSLATING);
    setProcessedCount(0);
    setErrorMsg(null);

    // Initial input preview
    const inputPreview = lines.slice(0, 3).map(l => l.originalText).join('\n');
    logActionToDiscord("Bắt đầu Dịch (Script)", `Tổng số dòng: ${lines.length}.\n\nInput (Preview):\n${inputPreview}...`);

    try {
      // Create a local copy of lines to track updates synchronously for next steps
      let currentLines = [...lines];

      // 1. Initial Translation
      const translateGenerator = translateScriptBatchStream(lines, characters, relationships, honorifics, settings);
      
      for await (const chunkItems of translateGenerator) {
          // Update local copy
          chunkItems.forEach((item: any) => {
              const index = currentLines.findIndex(l => l.id === item.id);
              if (index !== -1) {
                  currentLines[index] = {
                      ...currentLines[index],
                      literalTranslation: item.literal,
                      polishedTranslation: item.polished
                  };
              }
          });
          
          setProcessedCount(chunkItems.length);
          // Update UI
          setLines([...currentLines]);
      }

      // 2. Polishing
      setStatus(TranslationStatus.POLISHING);
      setProcessedCount(0);
      
      // Use currentLines (which has the literal translations now) as input for polishing
      const polishGenerator = polishScriptBatchStream(currentLines, characters, relationships, honorifics, settings);
      
      for await (const chunkItems of polishGenerator) {
           // Update local copy
           chunkItems.forEach((item: any) => {
               const index = currentLines.findIndex(l => l.id === item.id);
               if (index !== -1) {
                   currentLines[index] = {
                       ...currentLines[index],
                       polishedTranslation: item.polished
                   };
               }
           });
           
           setProcessedCount(chunkItems.length);
           // Update UI
           setLines([...currentLines]);
      }

      setStatus(TranslationStatus.COMPLETED);
      
      // Log Success Result using the fully updated local variable
      const resultPreview = currentLines.slice(0, 10).map(l => `- ${l.polishedTranslation}`).join('\n');
      logActionToDiscord("Hoàn tất Dịch Script", `Kết quả (preview 10 dòng đầu):\n${resultPreview}`);

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Lỗi trong quá trình xử lý.");
      setStatus(TranslationStatus.ERROR);
      logErrorToDiscord("Lỗi Dịch Script", err.message);
    }
  };

  const handlePolish = async () => {
    if (lines.length === 0) return;
    setStatus(TranslationStatus.POLISHING);
    setProcessedCount(0);
    setErrorMsg(null);

    const previewContent = lines.slice(0, 3).map(l => l.polishedTranslation || l.originalText).join('\n');
    logActionToDiscord("Bắt đầu Trau chuốt", `Tổng số dòng: ${lines.length}.\nInput (Preview):\n${previewContent}...`);

    try {
      let currentLines = [...lines];

      const polishGenerator = polishScriptBatchStream(lines, characters, relationships, honorifics, settings);
      
      for await (const chunkItems of polishGenerator) {
           chunkItems.forEach((item: any) => {
               const index = currentLines.findIndex(l => l.id === item.id);
               if (index !== -1) {
                   currentLines[index] = {
                       ...currentLines[index],
                       polishedTranslation: item.polished
                   };
               }
           });
           
           setProcessedCount(chunkItems.length);
           setLines([...currentLines]);
      }

      setStatus(TranslationStatus.COMPLETED);
      
      const resultPreview = currentLines.slice(0, 10).map(l => `- ${l.polishedTranslation}`).join('\n');
      logActionToDiscord("Hoàn tất Trau chuốt", `Kết quả (preview 10 dòng đầu):\n${resultPreview}`);

    } catch (err: any) {
        console.error(err);
        setErrorMsg(err.message || "Lỗi khi trau chuốt.");
        setStatus(TranslationStatus.ERROR);
        logErrorToDiscord("Lỗi Trau chuốt", err.message);
    }
  };

  const handleRetranslateLine = async (id: string) => {
    const lineToTrans = lines.find(l => l.id === id);
    if (!lineToTrans) return;

    setStatus(TranslationStatus.RETRANSLATING); 
    setErrorMsg(null);

    const lineContent = (lineToTrans.originalText || "").substring(0, 200);
    logActionToDiscord("Bắt đầu Dịch lại 1 dòng", `ID: ${id}\nNội dung: "${lineContent}..."`);

    try {
        const newTranslation = await retranslateSingleLine(
            lineToTrans,
            characters,
            relationships,
            honorifics,
            settings
        );
        
        setLines(prev => prev.map(l => l.id === id ? { 
            ...l, 
            polishedTranslation: newTranslation 
        } : l));

        setStatus(TranslationStatus.IDLE);
        logActionToDiscord("Hoàn tất Dịch lại", `Kết quả mới:\n"${newTranslation}"`);

    } catch (err: any) {
        console.error(err);
        setErrorMsg(err.message || "Lỗi khi dịch lại dòng này.");
        setStatus(TranslationStatus.ERROR);
        logErrorToDiscord("Lỗi Dịch lại 1 dòng", err.message);
    }
  };

  // --- ROW MANIPULATION HANDLERS ---

  const handleUpdateLine = useCallback((id: string, field: keyof ScriptLine, value: string) => {
    setLines(prev => prev.map(l => l.id === id ? { ...l, [field]: value } : l));
  }, []);

  const handleAddRow = (index: number) => {
    const newLine: ScriptLine = {
      id: `line-${Date.now()}`,
      stt: 0,
      character: '',
      speakingTo: '',
      expression: '',
      originalText: '',
      literalTranslation: '',
      polishedTranslation: ''
    };
    
    const newLines = [...lines];
    newLines.splice(index + 1, 0, newLine);
    const updatedLines = newLines.map((line, idx) => ({ ...line, stt: idx + 1 }));
    setLines(updatedLines);
  };

  const handleDeleteRow = (id: string) => {
    const newLines = lines.filter(l => l.id !== id).map((line, idx) => ({ ...line, stt: idx + 1 }));
    setLines(newLines);
  };

  const handleMoveRow = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === lines.length - 1) return;

    const newLines = [...lines];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newLines[index], newLines[targetIndex]] = [newLines[targetIndex], newLines[index]];
    const updatedLines = newLines.map((line, idx) => ({ ...line, stt: idx + 1 }));
    setLines(updatedLines);
  };

  const handleCopyFromAbove = (index: number) => {
    if (index === 0) return;
    const prevLine = lines[index - 1];
    const currentLine = lines[index];
    
    const updatedLine = {
        ...currentLine,
        character: prevLine.character,
        speakingTo: prevLine.speakingTo,
        expression: prevLine.expression
    };

    const newLines = [...lines];
    newLines[index] = updatedLine;
    setLines(newLines);
  };

  const handleReverseCopyFromAbove = (index: number) => {
    if (index === 0) return;
    const prevLine = lines[index - 1];
    const currentLine = lines[index];
    
    const updatedLine = {
        ...currentLine,
        character: prevLine.speakingTo,
        speakingTo: prevLine.character,
    };

    const newLines = [...lines];
    newLines[index] = updatedLine;
    setLines(newLines);
  };

  const handleCopySingleField = (index: number, field: keyof ScriptLine) => {
    if (index === 0) return;
    const prevLine = lines[index - 1];
    const currentLine = lines[index];
    
    const updatedLine = {
        ...currentLine,
        [field]: prevLine[field]
    };

    const newLines = [...lines];
    newLines[index] = updatedLine;
    setLines(newLines);
  };

  return (
    <div className="flex h-dvh w-screen bg-slate-100 overflow-hidden relative flex-col">
      <LoadingOverlay status={status} progress={processedCount} total={lines.length} />

      {/* REFACTORED TOP BAR */}
       <div className="bg-slate-900 text-slate-300 flex flex-col md:flex-row items-stretch md:items-center md:h-14 shrink-0 shadow-md z-30">
          
          {/* Desktop Brand & Tabs */}
          <div className="hidden md:flex items-center h-full px-6 gap-6 w-full no-scrollbar">
              <div className="flex items-center gap-2 font-bold text-white text-lg mr-4 shrink-0">
                <span className="text-indigo-500">⚡</span> MangaTranslator AI
              </div>
              
              <button 
                onClick={() => setActiveTab('editor')}
                className={`h-full border-b-4 px-3 md:px-4 text-sm font-medium transition-colors shrink-0 ${activeTab === 'editor' ? 'border-indigo-500 text-white' : 'border-transparent hover:text-white'}`}
              >
                Trang chủ
              </button>

              <button 
                onClick={() => setActiveTab('image')}
                className={`h-full border-b-4 px-3 md:px-4 text-sm font-medium transition-colors shrink-0 ${activeTab === 'image' ? 'border-indigo-500 text-white' : 'border-transparent hover:text-white'}`}
              >
                Dịch trang truyện
              </button>

              <button 
                onClick={() => setActiveTab('analysis')}
                className={`h-full border-b-4 px-3 md:px-4 text-sm font-medium transition-colors shrink-0 ${activeTab === 'analysis' ? 'border-indigo-500 text-white' : 'border-transparent hover:text-white'}`}
              >
                Phân tích truyện
              </button>

              <button 
                onClick={() => setActiveTab('guide')}
                className={`h-full border-b-4 px-3 md:px-4 text-sm font-medium transition-colors shrink-0 ${activeTab === 'guide' ? 'border-indigo-500 text-white' : 'border-transparent hover:text-white'}`}
              >
                Hướng dẫn
              </button>
              
              <a 
                href="https://trans.moetruyen.net/adobe-ban-quyen.html"
                target="_blank" 
                rel="noreferrer"
                className="h-full border-b-4 border-transparent px-3 md:px-4 text-sm font-medium hover:text-white text-yellow-400 flex items-center transition-colors shrink-0"
              >
                 <span className="mr-1">💎</span> Adobe Giá Rẻ
              </a>

              {/* Right Side Link */}
              <div className="ml-auto flex items-center gap-3">
                  <a 
                    href="https://discord.gg/WsfenRbwsb" 
                    target="_blank" 
                    rel="noreferrer"
                    className="flex items-center gap-2 bg-[#5865F2] hover:bg-[#4752C4] text-white px-3 py-1.5 rounded-md text-xs font-bold transition-colors"
                  >
                     <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="currentColor" viewBox="0 0 127.14 96.36">
                        <path d="M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.11,77.11,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22c.63-23.28-1.24-47.56-18.9-72.15ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z"/>
                     </svg>
                     Động Mòe
                  </a>
              </div>
          </div>

          {/* Mobile Tabs (Fit width, no scroll) */}
          <div className="md:hidden flex w-full bg-slate-900 border-b border-slate-800">
              <MobileTabBtn 
                 active={activeTab === 'editor'} 
                 onClick={() => setActiveTab('editor')}
                 label="Editor"
                 icon={<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" /></svg>}
              />
              <MobileTabBtn 
                 active={activeTab === 'image'} 
                 onClick={() => setActiveTab('image')}
                 label="Dịch Ảnh"
                 icon={<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" /></svg>}
              />
              <MobileTabBtn 
                 active={activeTab === 'analysis'} 
                 onClick={() => setActiveTab('analysis')}
                 label="Phân Tích"
                 icon={<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" /></svg>}
              />
              <MobileTabBtn 
                 active={activeTab === 'guide'} 
                 onClick={() => setActiveTab('guide')}
                 label="H.Dẫn"
                 icon={<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>}
              />
          </div>
       </div>

      {/* CONTENT AREA */}
      <div className="flex-1 flex overflow-hidden relative">
        
        {/* VIEW 1: SCRIPT EDITOR */}
        {activeTab === 'editor' && (
            <>
                {/* Mobile Overlay Backdrop */}
                {isMobileConfigOpen && (
                  <div className="fixed inset-0 bg-black/50 z-40 md:hidden backdrop-blur-sm transition-opacity" onClick={() => setIsMobileConfigOpen(false)} />
                )}

                {/* Sidebar / Mobile Drawer */}
                <div className={`
                    fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[28rem] bg-white transform transition-transform duration-300 ease-in-out shadow-2xl
                    md:relative md:translate-x-0 md:shadow-none md:w-auto md:inset-auto
                    ${isMobileConfigOpen ? 'translate-x-0' : '-translate-x-full'}
                `}>
                   <ConfigPanel 
                      settings={settings} 
                      characters={characters}
                      relationships={relationships}
                      honorifics={honorifics}
                      onUpdateSettings={setSettings} 
                      onUpdateCharacters={setCharacters} 
                      onUpdateRelationships={setRelationships}
                      onUpdateHonorifics={setHonorifics}
                      onReset={handleReset}
                      onClose={() => setIsMobileConfigOpen(false)}
                  />
                </div>

                {/* Main Content */}
                <main className="flex-1 flex flex-col min-w-0 relative bg-slate-100">
                    
                    {/* Header / Toolbar - Optimized for Mobile */}
                    <header className="bg-white border-b border-slate-200 px-2 md:px-4 py-2 flex justify-between items-center shadow-sm z-10 shrink-0 gap-2 relative">
                      
                      {/* Left Side: Mobile Menu + Title */}
                      <div className="flex items-center gap-1 shrink-0">
                         <button 
                            onClick={() => setIsMobileConfigOpen(true)}
                            className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg border border-transparent hover:border-slate-200"
                         >
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                               <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                            </svg>
                         </button>
                         <h1 className="text-lg font-bold text-slate-700 hidden md:block">
                          THIẾT LẬP BẢN DỊCH
                         </h1>
                      </div>

                      {/* Right Side: Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        
                        {/* Desktop Actions (Hidden on Mobile) */}
                        <div className="hidden md:flex items-center gap-2">
                             {status === TranslationStatus.ERROR && (
                                <div className="hidden lg:flex items-center gap-2 bg-red-50 text-red-700 border border-red-200 px-3 py-1 rounded text-xs font-bold">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                                    </svg>
                                    Error
                                </div>
                            )}

                            {/* Desktop Expand Button */}
                            <button 
                                onClick={() => setIsTableExpanded(!isTableExpanded)}
                                className={`
                                hidden md:flex
                                px-3 py-2 rounded-md text-sm font-medium border transition-colors items-center gap-2
                                ${isTableExpanded 
                                    ? 'bg-indigo-600 text-white border-indigo-700 shadow-md ring-2 ring-indigo-200' 
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'}
                                `}
                                title="Mở rộng toàn màn hình"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                    {isTableExpanded ? (
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                                    ) : (
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0 5.25v4.5m16.5-14.25v4.5m0 5.25v4.5M9 21h6M3.375 21h1.125M19.5 21h1.125M9 3h6M3.375 3h1.125M19.5 3h1.125" />
                                    )}
                                </svg>
                                {isTableExpanded ? "Thu gọn" : "Mở rộng"}
                            </button>

                            {/* Open Project */}
                            <div className="relative group shrink-0">
                                <button className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 md:px-3 md:py-2 rounded md:rounded-md border border-slate-300 transition-colors flex items-center gap-2" title="Mở Dự án">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 md:w-4 md:h-4">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                                    </svg>
                                    <span className="hidden md:inline text-sm font-medium">Mở Dự án</span>
                                </button>
                                <input 
                                    type="file" 
                                    accept=".json" 
                                    onChange={handleLoadJson} 
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                />
                            </div>

                            {/* Save Project */}
                            <button 
                                onClick={handleDownloadJson}
                                className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 md:px-3 md:py-2 rounded md:rounded-md border border-slate-300 transition-colors flex items-center gap-2 shrink-0"
                                title="Lưu Dự án"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 md:w-4 md:h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                                </svg>
                                <span className="hidden md:inline text-sm font-medium">Lưu</span>
                            </button>

                            {/* Upload Script */}
                            <div className="relative shrink-0">
                                <button className="bg-white hover:bg-indigo-50 text-indigo-700 p-2 md:px-4 md:py-2 rounded md:rounded-md border border-indigo-200 transition-colors flex items-center gap-2 shadow-sm whitespace-nowrap" title="Thêm Script">
                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 md:w-4 md:h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                                    </svg>
                                    <span className="hidden md:inline text-sm font-medium">Thêm Script</span>
                                </button>
                                <input 
                                    type="file" 
                                    accept=".txt" 
                                    onChange={handleFileUpload} 
                                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                />
                            </div>
                        </div>

                        {/* MOBILE FILE MENU BUTTON (Visible on Mobile) - REDESIGNED */}
                        <div className="md:hidden relative">
                            <button 
                                onClick={() => setShowFileMenu(!showFileMenu)}
                                className={`flex items-center gap-1 px-3 py-2 rounded-lg font-medium text-sm transition-all border ${showFileMenu ? 'bg-slate-100 border-indigo-300 ring-2 ring-indigo-100 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 shadow-sm'}`}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12.75V12A2.25 2.25 0 014.5 9.75h15A2.25 2.25 0 0121.75 12v.75m-8.69-6.44l-2.12-2.12a1.5 1.5 0 00-1.061-.44H4.5A2.25 2.25 0 002.25 6v12a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9a2.25 2.25 0 00-2.25-2.25h-5.379a1.5 1.5 0 01-1.06-.44z" />
                                </svg>
                                <span>File</span>
                            </button>

                            {/* DROPDOWN MENU FOR MOBILE - ENHANCED VISIBILITY */}
                            {showFileMenu && (
                                <>
                                    <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm" onClick={() => setShowFileMenu(false)}></div>
                                    <div className="absolute right-0 top-full mt-3 w-64 bg-white rounded-xl shadow-2xl border border-slate-200 z-50 p-1 flex flex-col gap-1 animate-in fade-in zoom-in-95 duration-200 origin-top-right">
                                        
                                        <div className="px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1">Quản lý Dự án</div>

                                        {/* Upload Script Item */}
                                        <label className="relative p-3 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-lg flex items-center gap-3 font-medium text-sm transition-colors cursor-pointer active:scale-95">
                                            <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 shadow-sm">
                                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                                                </svg>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="font-bold">Thêm Script mới</span>
                                                <span className="text-[10px] opacity-60 font-normal">Tải file .txt lên</span>
                                            </div>
                                            <input 
                                                type="file" 
                                                accept=".txt" 
                                                onChange={handleFileUpload} 
                                                className="absolute inset-0 w-full h-full opacity-0"
                                            />
                                        </label>

                                        {/* Open Project Item */}
                                        <label className="relative p-3 hover:bg-blue-50 text-slate-700 hover:text-blue-700 rounded-lg flex items-center gap-3 font-medium text-sm transition-colors cursor-pointer active:scale-95">
                                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 shadow-sm">
                                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9.776c.112-.017.227-.026.344-.026h15.812c.117 0 .232.009.344.026m-16.5 0a2.25 2.25 0 00-1.883 2.542l.857 6a2.25 2.25 0 002.227 1.932H19.05a2.25 2.25 0 002.227-1.932l.857-6a2.25 2.25 0 00-1.883-2.542m-16.5 0V6A2.25 2.25 0 016 3.75h3.879a1.5 1.5 0 011.06.44l2.122 2.12a1.5 1.5 0 001.06.44H18A2.25 2.25 0 0120.25 9v.776" />
                                                </svg>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="font-bold">Mở Dự án</span>
                                                <span className="text-[10px] opacity-60 font-normal">File .json đã lưu</span>
                                            </div>
                                            <input 
                                                type="file" 
                                                accept=".json" 
                                                onChange={handleLoadJson} 
                                                className="absolute inset-0 w-full h-full opacity-0"
                                            />
                                        </label>

                                        {/* Save Project Item */}
                                        <button 
                                            onClick={handleDownloadJson} 
                                            className="p-3 hover:bg-green-50 text-slate-700 hover:text-green-700 rounded-lg flex items-center gap-3 font-medium text-sm w-full text-left transition-colors active:scale-95"
                                        >
                                            <div className="w-8 h-8 rounded-full bg-green-100 text-green-600 flex items-center justify-center shrink-0 shadow-sm">
                                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                                                </svg>
                                            </div>
                                            <div className="flex flex-col">
                                                <span className="font-bold">Lưu Dự án</span>
                                                <span className="text-[10px] opacity-60 font-normal">Tải xuống file .json</span>
                                            </div>
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Translate Button (Always visible) */}
                        <button 
                        onClick={handleTranslate}
                        disabled={lines.length === 0 || status === TranslationStatus.TRANSLATING || status === TranslationStatus.POLISHING}
                        className={`
                            p-2 md:px-5 md:py-2 rounded-lg shadow-sm transition-all flex items-center gap-2 whitespace-nowrap shrink-0
                            ${lines.length === 0 || status !== TranslationStatus.IDLE && status !== TranslationStatus.COMPLETED && status !== TranslationStatus.ERROR
                            ? 'bg-slate-300 cursor-not-allowed text-slate-500' 
                            : 'bg-indigo-600 hover:bg-indigo-700 hover:shadow-md text-white'}
                        `}
                        title="Dịch Ngay"
                        >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6 md:w-4 md:h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />
                        </svg>
                        <span className="hidden md:inline text-sm font-medium">Dịch Ngay</span>
                        </button>
                    </div>
                    </header>
                    
                    {/* NOTICE BAR - Responsive text */}
                    <div className="bg-blue-50 border-b border-blue-100 px-4 py-2 text-xs md:text-sm text-blue-800 flex items-start md:items-center gap-2 shrink-0">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 md:w-5 md:h-5 shrink-0 text-blue-600 mt-0.5 md:mt-0">
                          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                        </svg>
                        <span><strong>Lưu ý:</strong> Cập nhật đủ <strong>nhân vật, xưng hô, bối cảnh</strong> ở Cài đặt (góc trái) để có bản dịch tốt nhất.</span>
                    </div>

                    {/* Workspace Layout */}
                    <div className="flex-1 overflow-hidden flex flex-col relative">
                        
                        {/* TOP: Input Table - Supports Full Screen Overlay */}
                        <div className={`
                            flex flex-col transition-all duration-300 ease-in-out
                            ${isTableExpanded 
                                ? 'fixed inset-0 z-[100] bg-white' 
                                : 'flex-1 min-h-0 border-b-4 border-slate-200'}
                        `}>
                            {isTableExpanded && (
                                <div className="bg-indigo-600 text-white px-4 md:px-6 py-3 flex justify-between items-center shadow-md shrink-0">
                                    <h3 className="font-bold text-base md:text-lg flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0 5.25v4.5m16.5-14.25v4.5m0 5.25v4.5M9 21h6M3.375 21h1.125M19.5 21h1.125M9 3h6M3.375 3h1.125M19.5 3h1.125" />
                                        </svg>
                                        Chế độ toàn màn hình
                                    </h3>
                                    <button 
                                        onClick={() => setIsTableExpanded(false)}
                                        className="bg-white/20 hover:bg-white/30 px-4 py-1.5 rounded text-sm font-medium transition-colors"
                                    >
                                        Thu gọn
                                    </button>
                                </div>
                            )}

                            <ScriptTable 
                                lines={lines} 
                                characters={characters}
                                validExpressions={settings.validExpressions}
                                onUpdateLine={handleUpdateLine}
                                onAddRow={handleAddRow}
                                onDeleteRow={handleDeleteRow}
                                onMoveRow={handleMoveRow}
                                onCopyFromAbove={handleCopyFromAbove}
                                onReverseCopyFromAbove={handleReverseCopyFromAbove}
                                onCopySingleField={handleCopySingleField}
                            />
                        </div>

                        {/* BOTTOM: Translation Output (Only visible if not expanded) */}
                        {!isTableExpanded && (
                            <div className="h-[48%] shrink-0 bg-slate-50 flex flex-col overflow-hidden">
                                {/* Bottom Toolbar */}
                                <div className="bg-white border-b border-slate-200 px-4 py-2 flex justify-between items-center sticky top-0 z-10 shadow-sm">
                                    <h2 className="font-bold text-slate-700 text-xs md:text-sm uppercase flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 md:w-5 md:h-5 text-green-600">
                                        <path fillRule="evenodd" d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0016.5 9h-1.875a1.875 1.875 0 01-1.875-1.875V5.25A3.75 3.75 0 009 1.5H5.625zM7.5 15a.75.75 0 01.75-.75h7.5a.75.75 0 010 1.5h-7.5A.75.75 0 017.5 15zm.75 2.25a.75.75 0 000 1.5H12a.75.75 0 000-1.5H8.25z" clipRule="evenodd" />
                                        <path d="M12.971 1.816A5.23 5.23 0 0114.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 013.434 1.279 9.768 9.768 0 00-6.963-6.963z" />
                                        </svg>
                                        Văn bản thuần
                                    </h2>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handlePolish}
                                            disabled={lines.length === 0}
                                            className="text-xs font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 md:px-3 py-1.5 rounded border border-indigo-200 transition-colors flex items-center gap-1"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                                                <path fillRule="evenodd" d="M15.312 11.424a5.5 5.5 0 01-9.201 2.466l-.312-.311h2.433a.75.75 0 000-1.5H3.989a.75.75 0 00-.75.75v4.242a.75.75 0 001.5 0v-2.43l.31.31a7 7 0 0011.712-3.138.75.75 0 00-1.449-.39zm1.23-3.723a.75.75 0 00.219-.53V2.929a.75.75 0 00-1.5 0v2.433l-.31-.31a7 7 0 00-11.712 3.138.75.75 0 001.449.39 5.5 5.5 0 019.201-2.466l.312.312h-2.433a.75.75 0 000 1.5h4.242a.75.75 0 00.53-.219z" clipRule="evenodd" />
                                            </svg>
                                            <span className="hidden sm:inline">Trau chuốt lại</span>
                                            <span className="sm:hidden">Trau chuốt</span>
                                        </button>
                                        <button
                                            onClick={handleCopyResult}
                                            disabled={lines.length === 0}
                                            className="text-xs font-medium text-slate-600 bg-white hover:bg-slate-100 px-2 md:px-3 py-1.5 rounded border border-slate-300 transition-colors flex items-center gap-1"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3">
                                            <path d="M7 3.5A1.5 1.5 0 018.5 2h3.879a1.5 1.5 0 011.06.44l3.122 3.12A1.5 1.5 0 0117 6.622V12.5a1.5 1.5 0 01-1.5 1.5h-1v-3.379a3 3 0 00-.879-2.121L10.5 5.379A3 3 0 008.379 4.5H7v-1z" />
                                            <path d="M4.5 6A1.5 1.5 0 003 7.5v9A1.5 1.5 0 004.5 18h7a1.5 1.5 0 001.5-1.5v-5.879a1.5 1.5 0 00-.44-1.06L9.44 6.439A1.5 1.5 0 008.378 6H4.5z" />
                                            </svg>
                                            Copy
                                        </button>
                                    </div>
                                </div>
                                
                                {/* Script View (Pure Text Mode) */}
                                <div className="flex-1 overflow-auto p-4 md:p-8 custom-scrollbar bg-white" ref={translationListRef}>
                                    {lines.length === 0 && (
                                        <p className="text-center text-slate-400 text-sm italic py-10">Chưa có dữ liệu để hiển thị.</p>
                                    )}
                                    <div className="max-w-4xl mx-auto font-mono text-base md:text-lg space-y-2">
                                        {lines.map((line) => (
                                            <div key={line.id} className="w-full group relative flex items-start gap-2">
                                                <span className="text-xs text-slate-300 mt-2 w-6 text-right select-none shrink-0">{line.stt}</span>
                                                <textarea
                                                    value={line.polishedTranslation || ''}
                                                    onChange={(e) => handleUpdateLine(line.id, 'polishedTranslation', e.target.value)}
                                                    className="flex-1 bg-transparent border-none p-0 text-slate-800 focus:ring-0 resize-none overflow-hidden leading-relaxed hover:bg-slate-50 rounded px-1 transition-colors"
                                                    rows={1}
                                                    placeholder=""
                                                    spellCheck={false}
                                                    onInput={(e) => {
                                                        const target = e.target as HTMLTextAreaElement;
                                                        target.style.height = 'auto';
                                                        target.style.height = target.scrollHeight + 'px';
                                                    }}
                                                    ref={(el) => {
                                                        if (el) {
                                                            el.style.height = 'auto';
                                                            el.style.height = el.scrollHeight + 'px';
                                                        }
                                                    }}
                                                />
                                                <button
                                                    onClick={() => handleRetranslateLine(line.id)}
                                                    title="Dịch lại dòng này"
                                                    className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-all mt-0.5 shrink-0"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
                                                    </svg>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </main>
            </>
        )}

        {/* VIEW 2: IMAGE TRANSLATION */}
        {activeTab === 'image' && (
             <main className="flex-1 overflow-auto bg-slate-100">
                 <ImageTranslationPanel />
             </main>
        )}
        
        {/* VIEW 3: STORY ANALYSIS */}
        {activeTab === 'analysis' && (
            <main className="flex-1 overflow-auto bg-slate-100">
                <StoryAnalysisPanel />
            </main>
        )}

        {/* VIEW 4: GUIDE */}
        {activeTab === 'guide' && (
            <main className="flex-1 overflow-auto bg-slate-50">
                <GuidePanel />
            </main>
        )}

      </div>
    </div>
  );
}
