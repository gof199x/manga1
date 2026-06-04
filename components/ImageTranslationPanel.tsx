import React, { useState, useRef, useEffect } from 'react';
import { ComicPage, ImageProcessStatus } from '../types';
import { performOCR, translateImageText } from '../services/geminiService';
import { logActionToDiscord, logErrorToDiscord } from '../services/loggingService';

// Sub-component for Image Zoom and Scanning Effect
const ZoomableImage: React.FC<{ 
  src: string; 
  status: ImageProcessStatus;
  alt: string;
}> = ({ src, status, alt }) => {
  const imgRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!imgRef.current || !containerRef.current) return;
    
    const { left, top, width, height } = containerRef.current.getBoundingClientRect();
    
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;

    imgRef.current.style.transformOrigin = `${x}% ${y}%`;
  };

  return (
    <div 
      className="w-full h-full bg-slate-900 rounded-lg relative scan-container zoom-wrapper group flex items-start justify-center border border-slate-700 overflow-hidden min-h-[400px] md:min-h-[600px]"
      ref={containerRef}
      onMouseMove={handleMouseMove}
    >
      <img 
        ref={imgRef}
        src={src} 
        alt={alt} 
        className="zoom-image object-contain max-h-[85vh] w-auto mx-auto" 
      />
      
      {/* Scanning Effect Overlay - Only visible during OCR */}
      {status === ImageProcessStatus.OCR_PROCESSING && (
        <>
            <div className="scan-line"></div>
            <div className="scan-overlay"></div>
        </>
      )}
      
      <div className="absolute bottom-4 right-4 z-20 bg-black/70 backdrop-blur-md text-white text-xs px-3 py-1.5 rounded-full opacity-100 pointer-events-none shadow-lg border border-white/20 hidden md:block">
        🔍 Di chuột để Zoom
      </div>
    </div>
  );
};

export const ImageTranslationPanel: React.FC = () => {
  const [comicType, setComicType] = useState('Manga (Nhật)');
  const [pages, setPages] = useState<ComicPage[]>([]);
  const [combinedOCR, setCombinedOCR] = useState('');
  const [combinedTranslation, setCombinedTranslation] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null); // Toast state
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto update combined result whenever pages change
  useEffect(() => {
    const validPages = pages.filter(p => p.status !== ImageProcessStatus.IDLE);

    const ocrText = validPages
        .map((p, idx) => `--- TRANG ${idx + 1}: ${p.file.name} ---\n${p.ocrText || '(Chưa có nội dung OCR)'}`)
        .join('\n\n');
    
    const transText = validPages
        .map((p, idx) => `--- TRANG ${idx + 1}: ${p.file.name} ---\n${p.translatedText || '(Chưa dịch)'}`)
        .join('\n\n');

    setCombinedOCR(ocrText);
    setCombinedTranslation(transText);
  }, [pages]);

  // Toast Helper
  const showToast = (msg: string) => {
      setToastMsg(msg);
      setTimeout(() => setToastMsg(null), 2000);
  };

  // Copy Helper
  const handleCopy = (text: string, label: string) => {
      if (!text) return;
      navigator.clipboard.writeText(text).then(() => {
          showToast(`Đã sao chép ${label}!`);
      });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      pages.forEach(p => URL.revokeObjectURL(p.previewUrl));

      const newPages: ComicPage[] = (Array.from(e.target.files) as File[]).slice(0, 30).map(file => ({
        id: `page-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        ocrText: '',
        translatedText: '',
        status: ImageProcessStatus.IDLE
      }));
      
      let finalPages = newPages;
      if (newPages.length > 30) {
          alert("Lưu ý: Chỉ được tải lên tối đa 30 ảnh. Các ảnh thừa đã bị loại bỏ.");
          finalPages = newPages.slice(0, 30);
      }
      setPages(finalPages);
      
      logActionToDiscord("Tải ảnh lên để dịch", `Số lượng ảnh: ${finalPages.length}, Loại truyện: ${comicType}`);
      
      setCombinedOCR('');
      setCombinedTranslation('');
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removePage = (id: string) => {
    setPages(prev => {
        const newPages = prev.filter(p => p.id !== id);
        const removed = prev.find(p => p.id === id);
        if(removed) URL.revokeObjectURL(removed.previewUrl);
        return newPages;
    });
  };

  const convertFileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const processPageOCR = async (pageId: string) => {
    const page = pages.find(p => p.id === pageId);
    if (!page) return;

    setPages(prev => prev.map(p => p.id === pageId ? { ...p, status: ImageProcessStatus.OCR_PROCESSING, error: undefined } : p));

    try {
      const base64 = await convertFileToBase64(page.file);
      const text = await performOCR(base64, comicType);
      
      setPages(prev => prev.map(p => p.id === pageId ? { 
        ...p, 
        ocrText: text, 
        status: ImageProcessStatus.OCR_COMPLETED 
      } : p));
      
      logActionToDiscord("Hoàn tất OCR Trang", `File: ${page.file.name}\nPreview: "${text.substring(0, 100)}..."`);

    } catch (error: any) {
      console.error(error);
      setPages(prev => prev.map(p => p.id === pageId ? { 
        ...p, 
        status: ImageProcessStatus.ERROR, 
        error: error.message || 'Lỗi khi quét OCR' 
      } : p));
      logErrorToDiscord("Lỗi OCR Trang", `${page.file.name}: ${error.message}`);
    }
  };

  const processPageTranslate = async (pageId: string) => {
    const page = pages.find(p => p.id === pageId);
    if (!page || !page.ocrText) return;

    setPages(prev => prev.map(p => p.id === pageId ? { ...p, status: ImageProcessStatus.TRANSLATING, error: undefined } : p));

    try {
      const translated = await translateImageText(page.ocrText, comicType);
      
      setPages(prev => prev.map(p => p.id === pageId ? { 
        ...p, 
        translatedText: translated, 
        status: ImageProcessStatus.COMPLETED 
      } : p));
      
      logActionToDiscord("Hoàn tất Dịch Ảnh", `File: ${page.file.name}\nKết quả: "${translated.substring(0, 100)}..."`);

    } catch (error: any) {
      console.error(error);
      setPages(prev => prev.map(p => p.id === pageId ? { 
        ...p, 
        status: ImageProcessStatus.ERROR, 
        error: error.message || 'Lỗi khi dịch' 
      } : p));
      logErrorToDiscord("Lỗi Dịch Ảnh", `${page.file.name}: ${error.message}`);
    }
  };

  const handleOCRAll = async () => {
    const pendingPages = pages.filter(p => p.status === ImageProcessStatus.IDLE || p.status === ImageProcessStatus.ERROR);
    logActionToDiscord("Bắt đầu OCR Tất cả", `Số lượng ảnh cần xử lý: ${pendingPages.length}`);

    for (const page of pages) {
      if (page.status === ImageProcessStatus.IDLE || page.status === ImageProcessStatus.ERROR) {
        await processPageOCR(page.id);
      }
    }
  };

  const handleTranslateAll = async () => {
    const readyPages = pages.filter(p => (p.status === ImageProcessStatus.OCR_COMPLETED || p.status === ImageProcessStatus.COMPLETED) && p.ocrText);
    logActionToDiscord("Bắt đầu Dịch Tất cả (Ảnh)", `Số lượng ảnh cần xử lý: ${readyPages.length}`);

    for (const page of pages) {
      if ((page.status === ImageProcessStatus.OCR_COMPLETED || page.status === ImageProcessStatus.COMPLETED) && page.ocrText) {
        await processPageTranslate(page.id);
      }
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-[1920px] mx-auto space-y-8 pb-32 relative">
      
      {/* TOAST NOTIFICATION */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-800 text-white px-5 py-3 rounded-lg shadow-xl animate-[bounce_0.5s] flex items-center gap-2 font-medium">
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 text-green-400">
               <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
             </svg>
             {toastMsg}
        </div>
      )}

      {/* --- HEADER CONTROLS --- */}
      <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
            <div className="flex-1">
                <h2 className="text-2xl md:text-3xl font-bold text-slate-800">Dịch Trang Truyện</h2>
                <p className="text-slate-500 text-sm md:text-base mt-1">Tải ảnh lên (JPG, PNG, WebP), AI sẽ quét chữ và dịch tự động. Hỗ trợ Zoom soi chi tiết.</p>
            </div>
            
            <div className="w-full lg:w-auto flex items-center gap-3 shrink-0 bg-slate-50 p-2 rounded-lg border border-slate-100">
                 <span className="font-bold text-slate-700 text-sm uppercase px-2">
                    Loại:
                 </span>
                 <select 
                    value={comicType}
                    onChange={(e) => setComicType(e.target.value)}
                    className="bg-white border border-slate-300 text-slate-800 text-sm rounded-md focus:ring-indigo-500 focus:border-indigo-500 block w-full lg:w-48 p-2 font-medium shadow-sm"
                 >
                     <option value="Manga (Nhật)">🇯🇵 Manga (Nhật)</option>
                     <option value="Manhwa (Hàn)">🇰🇷 Manhwa (Hàn)</option>
                     <option value="Manhua (Trung)">🇨🇳 Manhua (Trung)</option>
                 </select>
            </div>
        </div>

        {/* WARNING NOTICE */}
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-r-md">
            <div className="flex">
                <div className="flex-shrink-0">
                    <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                </div>
                <div className="ml-3">
                    <p className="text-sm text-yellow-700">
                        <strong>Lưu ý:</strong> AI ở đây không có thông tin về bối cảnh và quy tắc xưng hô cụ thể của dự án, nên bản dịch có thể không hay hoặc sai xưng hô. Hãy sử dụng chức năng <strong>Trang chủ</strong> để có bản dịch chuẩn xác nhất.
                    </p>
                </div>
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-1">
                <input 
                    type="file" 
                    multiple 
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                />
                <button 
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 md:py-4 rounded-xl font-medium flex flex-col items-center justify-center gap-1 transition-all shadow-md hover:shadow-lg"
                >
                    <div className="flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z" />
                        </svg>
                        <span className="text-base md:text-lg">Tải ảnh lên</span>
                    </div>
                    <span className="text-xs text-slate-400 font-normal opacity-80">Max 30 ảnh / lần</span>
                </button>
            </div>
            <button 
                onClick={handleOCRAll}
                disabled={pages.length === 0}
                className="bg-indigo-600 hover:bg-indigo-700 text-white py-3 md:py-4 rounded-xl font-bold text-sm md:text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex justify-center items-center gap-2"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 6.75h.75v.75h-.75v-.75zM6.75 16.5h.75v.75h-.75v-.75zM16.5 6.75h.75v.75h-.75v-.75zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75z" />
                </svg>
                QUÉT OCR (B1)
            </button>
            <button 
                onClick={handleTranslateAll}
                disabled={pages.length === 0}
                className="bg-green-600 hover:bg-green-700 text-white py-3 md:py-4 rounded-xl font-bold text-sm md:text-base transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg flex justify-center items-center gap-2"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
                     <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />
                </svg>
                DỊCH TẤT CẢ (B2)
            </button>
        </div>
      </div>

      {/* --- WORKSPACE --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
         {/* LEFT: Image List */}
         <div className="space-y-4">
            <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-slate-700 uppercase text-sm md:text-base">Danh sách trang ({pages.length})</h3>
                <button 
                   onClick={() => setPages([])}
                   disabled={pages.length === 0}
                   className="text-red-500 text-sm font-medium hover:bg-red-50 px-3 py-1 rounded transition-colors"
                >
                   Xóa tất cả
                </button>
            </div>

            {pages.length === 0 && (
                <div className="border-2 border-dashed border-slate-300 rounded-xl p-12 flex flex-col items-center justify-center text-slate-400 bg-slate-50 text-center">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12 mb-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                    </svg>
                    <p>Chưa có ảnh nào. Hãy tải lên để bắt đầu.</p>
                </div>
            )}

            <div className="space-y-6">
                {pages.map((page, index) => (
                    <div key={page.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                        <div className="bg-slate-50 px-4 py-2 border-b border-slate-100 flex justify-between items-center">
                            <span className="font-bold text-slate-700 text-sm truncate max-w-[200px]">Trang {index + 1}: {page.file.name}</span>
                            <div className="flex items-center gap-2">
                                <button onClick={() => removePage(page.id)} className="text-slate-400 hover:text-red-500 p-1">
                                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                                        <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 h-auto md:h-[600px]">
                            <div className="bg-slate-900 relative border-r border-slate-700 flex items-center justify-center p-2 min-h-[300px]">
                                <ZoomableImage src={page.previewUrl} status={page.status} alt={page.file.name} />
                            </div>
                            <div className="flex flex-col h-full overflow-hidden bg-white min-h-[400px]">
                                {/* OCR Section */}
                                <div className="flex-1 p-2 border-b border-slate-100 flex flex-col min-h-0">
                                    <div className="flex justify-between items-center mb-2 px-1">
                                        <label className="text-xs font-bold text-slate-500 uppercase">Văn bản gốc (OCR)</label>
                                        <div className="flex gap-2">
                                             <button 
                                                onClick={() => handleCopy(page.ocrText, 'OCR')}
                                                disabled={!page.ocrText}
                                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-30"
                                                title="Sao chép OCR"
                                             >
                                                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5" />
                                                 </svg>
                                             </button>
                                             <button 
                                                onClick={() => processPageOCR(page.id)}
                                                disabled={page.status === ImageProcessStatus.OCR_PROCESSING}
                                                className="text-xs font-medium bg-indigo-50 text-indigo-600 px-3 py-1 rounded hover:bg-indigo-100 transition-colors border border-indigo-100 disabled:opacity-70 min-w-[80px]"
                                             >
                                                {page.status === ImageProcessStatus.OCR_PROCESSING ? "Đang Quét..." : "Quét OCR"}
                                             </button>
                                        </div>
                                    </div>
                                    <textarea 
                                        className="flex-1 w-full p-3 text-base md:text-lg border border-slate-200 rounded-lg bg-slate-50 resize-none focus:ring-indigo-500 focus:border-indigo-500 font-mono leading-relaxed text-slate-700"
                                        value={page.ocrText}
                                        onChange={(e) => setPages(pages.map(p => p.id === page.id ? { ...p, ocrText: e.target.value } : p))}
                                        placeholder="Kết quả OCR sẽ hiện ở đây..."
                                    />
                                </div>

                                {/* Translation Section */}
                                <div className="flex-1 p-2 flex flex-col min-h-0 pb-4">
                                    <div className="flex justify-between items-center mb-2 px-1">
                                        <label className="text-xs font-bold text-slate-500 uppercase">Bản dịch</label>
                                        <div className="flex gap-2">
                                             <button 
                                                onClick={() => handleCopy(page.translatedText, 'Bản dịch')}
                                                disabled={!page.translatedText}
                                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-30"
                                                title="Sao chép bản dịch"
                                             >
                                                 <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5" />
                                                 </svg>
                                             </button>
                                            <button 
                                                onClick={() => processPageTranslate(page.id)}
                                                disabled={!page.ocrText || page.status === ImageProcessStatus.TRANSLATING}
                                                className="text-xs font-medium bg-green-50 text-green-600 px-3 py-1 rounded hover:bg-green-100 transition-colors border border-green-100 disabled:opacity-50 disabled:cursor-not-allowed min-w-[80px]"
                                            >
                                                {page.status === ImageProcessStatus.TRANSLATING ? "Đang Dịch..." : "Dịch"}
                                            </button>
                                        </div>
                                    </div>
                                    <textarea 
                                        className="flex-1 w-full p-3 text-base md:text-lg border border-slate-200 rounded-lg bg-white resize-none focus:ring-indigo-500 focus:border-indigo-500 leading-relaxed text-slate-800 mb-1"
                                        value={page.translatedText}
                                        onChange={(e) => setPages(pages.map(p => p.id === page.id ? { ...p, translatedText: e.target.value } : p))}
                                        placeholder="Bản dịch sẽ hiện ở đây..."
                                    />
                                </div>
                            </div>
                        </div>
                         {page.error && (
                            <div className="bg-red-50 text-red-600 px-4 py-2 text-xs border-t border-red-100">
                                Lỗi: {page.error}
                            </div>
                        )}
                    </div>
                ))}
            </div>
         </div>

         {/* RIGHT: Combined Text */}
         <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden sticky top-4 max-h-screen">
             <div className="bg-slate-800 text-white px-4 py-3 flex justify-between items-center shrink-0">
                <h3 className="font-bold uppercase text-sm">Tổng hợp Văn bản</h3>
             </div>
             <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
                 {/* COMBINED OCR COLUMN */}
                 <div className="flex-1 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col min-h-[300px] md:min-h-0">
                     <div className="bg-slate-100 px-3 py-2 text-xs font-bold text-slate-500 uppercase border-b border-slate-200 flex justify-between items-center">
                        <span>Text Gốc (OCR)</span>
                        <button 
                            onClick={() => handleCopy(combinedOCR, 'tổng hợp OCR')}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-200 rounded transition-colors"
                            title="Copy tổng hợp OCR"
                        >
                             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5" />
                             </svg>
                        </button>
                     </div>
                     <textarea 
                        readOnly
                        value={combinedOCR}
                        className="flex-1 w-full p-4 text-base md:text-lg bg-slate-50 resize-none focus:outline-none font-mono leading-relaxed overflow-auto custom-scrollbar"
                        placeholder="Văn bản OCR gộp..."
                     />
                 </div>
                 
                 {/* COMBINED TRANSLATION COLUMN */}
                 <div className="flex-1 flex flex-col min-h-[300px] md:min-h-0">
                    <div className="bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-600 uppercase border-b border-indigo-100 flex justify-between items-center">
                        <span>Bản Dịch</span>
                        <button 
                            onClick={() => handleCopy(combinedTranslation, 'tổng hợp bản dịch')}
                            className="p-1.5 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-100 rounded transition-colors"
                            title="Copy tổng hợp bản dịch"
                        >
                             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5" />
                             </svg>
                        </button>
                    </div>
                    <textarea 
                        readOnly
                        value={combinedTranslation}
                        className="flex-1 w-full p-4 text-base md:text-lg bg-white resize-none focus:outline-none leading-relaxed overflow-auto custom-scrollbar"
                        placeholder="Bản dịch gộp..."
                     />
                 </div>
             </div>
         </div>
      </div>
    </div>
  );
};