
import React, { useState, useRef } from 'react';
import { analyzeStoryBatch } from '../services/geminiService';
import { logActionToDiscord, logErrorToDiscord } from '../services/loggingService';
import { AnalysisResult } from '../types';

enum AnalysisStep {
  UPLOAD = 1,
  PROCESSING = 2,
  ANALYZING = 3,
  RESULT = 4
}

export const StoryAnalysisPanel: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [step, setStep] = useState<AnalysisStep>(AnalysisStep.UPLOAD);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [comicType, setComicType] = useState('Manga (Nhật Bản)');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Simulating PDF generation / Data preparation
  const convertFilesToBase64 = async (fileList: File[]): Promise<string[]> => {
    const promises = fileList.map(file => {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const res = reader.result as string;
            resolve(res.split(',')[1]); // Remove Data URL prefix
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    });
    return Promise.all(promises);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected = Array.from(e.target.files);
      if (selected.length > 50) {
        alert('Tối đa 50 ảnh. Đã chọn 50 ảnh đầu tiên.');
        setFiles(selected.slice(0, 50));
      } else {
        setFiles(selected);
      }
      setStep(AnalysisStep.UPLOAD);
      setResult(null);
      setErrorMsg(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleStartAnalysis = async () => {
    if (files.length === 0) return;

    logActionToDiscord("Bắt đầu Phân tích cốt truyện", `Số lượng ảnh: ${files.length}, Loại truyện: ${comicType}`);

    try {
      // Step 2: Processing
      setStep(AnalysisStep.PROCESSING);
      const base64Images = await convertFilesToBase64(files);
      await new Promise(resolve => setTimeout(resolve, 1000)); // UX pause

      // Step 3: Analyzing
      setStep(AnalysisStep.ANALYZING);
      const analysisData = await analyzeStoryBatch(base64Images, comicType);

      // Step 4: Result
      setResult(analysisData);
      setStep(AnalysisStep.RESULT);

      logActionToDiscord("Hoàn tất Phân tích", `Tóm tắt (Preview): "${analysisData.summary.substring(0, 200)}..."`);

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Có lỗi xảy ra trong quá trình phân tích.');
      setStep(AnalysisStep.UPLOAD);
      logErrorToDiscord("Lỗi Phân tích cốt truyện", err.message);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto min-h-screen flex flex-col">
      <h2 className="text-xl md:text-2xl font-bold text-slate-800 uppercase mb-6 md:mb-8 flex items-center gap-2">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
           <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
        </svg>
        PHÂN TÍCH CHƯƠNG TRUYỆN
      </h2>

      {/* STEPPER */}
      <div className="bg-white rounded-lg p-3 md:p-4 shadow-sm border border-slate-200 mb-6 md:mb-8 overflow-x-auto">
         <div className="flex justify-between items-center relative min-w-[300px]">
            <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-100 -z-0"></div>
            <div className={`relative z-10 flex flex-col items-center gap-2 ${step >= 1 ? 'text-indigo-600' : 'text-slate-400'}`}>
               <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold border-2 ${step >= 1 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-300'}`}>1</div>
               <span className="text-[10px] md:text-xs font-bold uppercase bg-white px-1">Tải File</span>
            </div>
             <div className={`relative z-10 flex flex-col items-center gap-2 ${step >= 2 ? 'text-indigo-600' : 'text-slate-400'}`}>
               <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold border-2 ${step >= 2 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-300'}`}>2</div>
               <span className="text-[10px] md:text-xs font-bold uppercase bg-white px-1">Xử lý</span>
            </div>
             <div className={`relative z-10 flex flex-col items-center gap-2 ${step >= 3 ? 'text-indigo-600' : 'text-slate-400'}`}>
               <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold border-2 ${step >= 3 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-300'}`}>3</div>
               <span className="text-[10px] md:text-xs font-bold uppercase bg-white px-1">Phân tích</span>
            </div>
             <div className={`relative z-10 flex flex-col items-center gap-2 ${step >= 4 ? 'text-green-600' : 'text-slate-400'}`}>
               <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold border-2 ${step >= 4 ? 'bg-green-600 text-white border-green-600' : 'bg-white border-slate-300'}`}>4</div>
               <span className="text-[10px] md:text-xs font-bold uppercase bg-white px-1">Kết quả</span>
            </div>
         </div>
      </div>

      {/* STEP 1: UPLOAD & CONFIG */}
      {step === AnalysisStep.UPLOAD && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 md:p-8 flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            
            {/* Config */}
            <div className="flex flex-col gap-2">
                <label className="font-bold text-slate-700 uppercase text-sm">Loại truyện</label>
                 <select 
                    value={comicType}
                    onChange={(e) => setComicType(e.target.value)}
                    className="bg-slate-50 border border-slate-300 text-slate-800 rounded-lg p-2.5 focus:ring-indigo-500 focus:border-indigo-500"
                 >
                     <option value="Manga (Nhật Bản)">Manga (Nhật Bản)</option>
                     <option value="Manhwa (Hàn Quốc)">Manhwa (Hàn Quốc)</option>
                     <option value="Manhua (Trung Quốc)">Manhua (Trung Quốc)</option>
                     <option value="Comic (Âu Mỹ)">Comic (Âu Mỹ)</option>
                 </select>
                 <p className="text-xs text-slate-500">Việc chọn đúng loại truyện sẽ giúp AI hiểu rõ hơn về phong cách và cách đọc truyện.</p>
            </div>

            <div className="border-t border-slate-100 my-2"></div>

            {/* Upload Area */}
            <div className="flex flex-col gap-2">
                 <label className="font-bold text-slate-700 uppercase text-sm flex justify-between">
                    <span>Tải lên File Truyện</span>
                    <span className="text-indigo-600 font-normal normal-case">Đã chọn: {files.length} / 50 ảnh</span>
                 </label>
                 <input 
                    type="file" 
                    multiple 
                    accept="image/*"
                    className="hidden"
                    ref={fileInputRef}
                    onChange={handleFileSelect}
                 />
                 
                 {files.length === 0 ? (
                     <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-slate-300 rounded-xl p-10 flex flex-col items-center gap-3 hover:bg-slate-50 hover:border-indigo-300 transition-all group"
                     >
                        <div className="p-4 bg-indigo-50 text-indigo-500 rounded-full group-hover:bg-indigo-100 transition-colors">
                             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                            </svg>
                        </div>
                        <span className="text-lg font-medium text-slate-600">Chọn file ảnh</span>
                        <span className="text-sm text-slate-400 text-center">Tải lên nhiều ảnh (Tối đa 50)</span>
                     </button>
                 ) : (
                    <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                        <div className="flex justify-between items-center mb-3">
                             <span className="font-medium text-slate-700">Đã sẵn sàng tải lên {files.length} file.</span>
                             <button onClick={() => setFiles([])} className="text-red-500 text-sm hover:underline">Xóa chọn lại</button>
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar">
                            {files.slice(0, 10).map((f, i) => (
                                <div key={i} className="w-16 h-20 bg-slate-200 rounded overflow-hidden shrink-0 border border-slate-300">
                                    <img src={URL.createObjectURL(f)} className="w-full h-full object-cover" alt="" />
                                </div>
                            ))}
                            {files.length > 10 && (
                                <div className="w-16 h-20 bg-slate-200 rounded flex items-center justify-center text-xs text-slate-500 font-bold shrink-0">
                                    +{files.length - 10}
                                </div>
                            )}
                        </div>
                    </div>
                 )}
            </div>
            
            {errorMsg && <div className="text-red-600 bg-red-50 p-3 rounded text-sm border border-red-100 font-medium flex items-center gap-2">
               <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
               </svg>
               {errorMsg}
            </div>}

            <button 
                onClick={handleStartAnalysis}
                disabled={files.length === 0}
                className="bg-slate-800 hover:bg-slate-900 text-white py-4 rounded-lg font-bold uppercase tracking-wide mt-4 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M10.5 3.75a6.75 6.75 0 100 13.5 6.75 6.75 0 000-13.5zM2.25 10.5a8.25 8.25 0 1114.59 5.28l4.69 4.69a.75.75 0 11-1.06 1.06l-4.69-4.69A8.25 8.25 0 012.25 10.5z" clipRule="evenodd" />
                </svg>
                Phân Tích Truyện
            </button>
        </div>
      )}

      {/* STEP 2 & 3: PROCESSING / ANALYZING */}
      {(step === AnalysisStep.PROCESSING || step === AnalysisStep.ANALYZING) && (
          <div className="flex-1 flex items-center justify-center flex-col bg-slate-50 rounded-xl border border-slate-200 p-10 animate-in fade-in zoom-in duration-300">
             <div className="relative w-24 h-24 mb-6">
                 <div className="absolute inset-0 border-4 border-slate-200 rounded-full"></div>
                 <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
                 <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-2xl">⚡</span>
                 </div>
             </div>
             <h3 className="text-xl font-bold text-slate-800 mb-2">
                {step === AnalysisStep.PROCESSING ? 'Đang xử lý & chuẩn bị...' : 'Đang phân tích...'}
             </h3>
             <p className="text-slate-500 max-w-md text-center">
                {step === AnalysisStep.PROCESSING 
                    ? 'Hệ thống đang chuẩn hóa hình ảnh.' 
                    : 'Gemini đang đọc và phân tích truyện. Vui lòng đợi 30-60 giây.'}
             </p>
          </div>
      )}

      {/* STEP 4: RESULTS */}
      {step === AnalysisStep.RESULT && result && (
         <div className="space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700 pb-20">
            
            {/* Warning Notice */}
             <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 flex gap-3 items-start">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 text-orange-500 shrink-0 mt-0.5">
                    <path fillRule="evenodd" d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" clipRule="evenodd" />
                </svg>
                <div>
                    <h4 className="font-bold text-orange-800 text-sm">Lưu ý quan trọng</h4>
                    <p className="text-sm text-orange-700 mt-1">AI có thể phân tích sai. Hãy kiểm tra lại.</p>
                </div>
            </div>

            {/* 1. Content */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <span className="w-2 h-6 bg-blue-500 rounded-sm"></span>
                        Nội dung
                    </h3>
                    <button 
                        onClick={() => navigator.clipboard.writeText(result.summary)}
                        className="text-xs bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded font-medium flex items-center gap-1"
                    >
                        Sao chép
                    </button>
                </div>
                <div className="p-6 text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {result.summary}
                </div>
            </div>

             {/* 2. Characters */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <span className="w-2 h-6 bg-indigo-500 rounded-sm"></span>
                        Nhân vật
                    </h3>
                    <button 
                        onClick={() => navigator.clipboard.writeText(result.characters)}
                        className="text-xs bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded font-medium flex items-center gap-1"
                    >
                        Sao chép
                    </button>
                </div>
                <div className="p-6 text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {result.characters}
                </div>
            </div>

            {/* 3. Honorifics (New Section) */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <span className="w-2 h-6 bg-purple-500 rounded-sm"></span>
                        Xưng hô & Furigana
                    </h3>
                    <button 
                        onClick={() => navigator.clipboard.writeText(result.honorifics)}
                        className="text-xs bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded font-medium flex items-center gap-1"
                    >
                        Sao chép
                    </button>
                </div>
                <div className="p-6 text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {result.honorifics || "Chưa phân tích được thông tin xưng hô."}
                </div>
            </div>

             {/* 4. Context */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-200 flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <span className="w-2 h-6 bg-emerald-500 rounded-sm"></span>
                        Bối cảnh
                    </h3>
                    <button 
                        onClick={() => navigator.clipboard.writeText(result.context)}
                        className="text-xs bg-white border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded font-medium flex items-center gap-1"
                    >
                        Sao chép
                    </button>
                </div>
                <div className="p-6 text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {result.context}
                </div>
            </div>
            
            <div className="flex justify-center pt-8">
                 <button 
                    onClick={() => { setStep(AnalysisStep.UPLOAD); setFiles([]); setResult(null); }}
                    className="bg-slate-800 text-white px-6 py-3 rounded-lg font-bold hover:bg-slate-900 transition-colors"
                 >
                    Phân tích truyện khác
                 </button>
            </div>

         </div>
      )}
    </div>
  );
};
