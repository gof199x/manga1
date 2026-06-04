import React from 'react';
import { ScriptLine, Character } from '../types';

interface ScriptTableProps {
  lines: ScriptLine[];
  characters: Character[];
  validExpressions: string[];
  onUpdateLine: (id: string, field: keyof ScriptLine, value: string) => void;
  onAddRow: (index: number) => void;
  onDeleteRow: (id: string) => void;
  onMoveRow: (index: number, direction: 'up' | 'down') => void;
  onCopyFromAbove: (index: number) => void;
  onReverseCopyFromAbove: (index: number) => void;
  onCopySingleField: (index: number, field: keyof ScriptLine) => void;
}

interface MobileCardRowProps {
  line: ScriptLine;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  characterOptions: { value: string; label: string }[];
  expressionOptions: { value: string; label: string }[];
  onUpdateLine: (id: string, field: keyof ScriptLine, value: string) => void;
  onMoveRow: (index: number, direction: 'up' | 'down') => void;
  onDeleteRow: (id: string) => void;
  onCopyFromAbove: (index: number) => void;
  onAddRow: (index: number) => void;
}

const MobileCardRow: React.FC<MobileCardRowProps> = ({ 
  line, 
  index, 
  isFirst, 
  isLast,
  characterOptions,
  expressionOptions,
  onUpdateLine, 
  onMoveRow, 
  onDeleteRow, 
  onCopyFromAbove, 
  onAddRow 
}) => (
    <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 flex flex-col gap-3 relative">
        <div className="flex justify-between items-center border-b border-slate-100 pb-2">
            <span className="font-bold text-slate-400 text-sm">#{line.stt}</span>
            <div className="flex items-center gap-2">
                 <button 
                    onClick={() => onMoveRow(index, 'up')}
                    disabled={isFirst}
                    className={`p-1 rounded ${isFirst ? 'text-slate-200' : 'text-slate-400 hover:bg-slate-100'}`}
                >
                   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M14.77 12.79a.75.75 0 01-1.06-.02L10 8.832 6.29 12.77a.75.75 0 11-1.08-1.04l4.25-4.5a.75.75 0 011.08 0l4.25 4.5a.75.75 0 01-.02 1.06z" clipRule="evenodd" /></svg>
                </button>
                <button 
                     onClick={() => onMoveRow(index, 'down')}
                     disabled={isLast}
                     className={`p-1 rounded ${isLast ? 'text-slate-200' : 'text-slate-400 hover:bg-slate-100'}`}
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01-.02-1.06z" clipRule="evenodd" /></svg>
                </button>
                <button 
                    onClick={() => onDeleteRow(line.id)}
                    className="text-red-400 hover:text-red-600 ml-2"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>
        </div>

        {/* Row 1: Character & Speaking To */}
        <div className="grid grid-cols-2 gap-3">
            <div>
                <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Nhân vật</label>
                <select
                    value={line.character}
                    onChange={(e) => onUpdateLine(line.id, 'character', e.target.value)}
                    className="w-full bg-slate-50 text-sm font-medium text-indigo-700 rounded p-2 border border-slate-200 focus:border-indigo-500 outline-none"
                >
                    {characterOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
            </div>
            <div>
                <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Nói với</label>
                <select
                    value={line.speakingTo}
                    onChange={(e) => onUpdateLine(line.id, 'speakingTo', e.target.value)}
                    className="w-full bg-slate-50 text-sm text-slate-600 rounded p-2 border border-slate-200 focus:border-indigo-500 outline-none"
                >
                    {characterOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                </select>
            </div>
        </div>

        {/* Row 2: Expression */}
        <div>
            <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Biểu hiện</label>
            <select
                value={line.expression}
                onChange={(e) => onUpdateLine(line.id, 'expression', e.target.value)}
                className="w-full bg-slate-50 text-sm text-slate-600 italic rounded p-2 border border-slate-200 focus:border-indigo-500 outline-none"
            >
                {expressionOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
            </select>
        </div>

        {/* Row 3: Original Text */}
        <div>
            <label className="text-[10px] uppercase font-bold text-slate-500 mb-1 block">Văn bản gốc</label>
             <textarea
                value={line.originalText}
                onChange={(e) => onUpdateLine(line.id, 'originalText', e.target.value)}
                className="w-full bg-white resize-none text-sm text-slate-800 border border-slate-200 rounded p-2 focus:border-indigo-500 outline-none"
                rows={3}
            />
        </div>

        {/* Actions Footer */}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-2 mt-1">
             <button 
                onClick={() => onCopyFromAbove(index)}
                disabled={isFirst}
                className="text-xs bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 px-3 py-1.5 rounded flex items-center gap-1 disabled:opacity-50"
             >
                Copy trên
             </button>
             <button 
                onClick={() => onAddRow(index)}
                className="text-xs bg-slate-100 hover:bg-green-50 text-slate-600 hover:text-green-600 px-3 py-1.5 rounded flex items-center gap-1"
             >
                + Thêm dưới
             </button>
        </div>
    </div>
);

export const ScriptTable: React.FC<ScriptTableProps> = ({ 
  lines, 
  characters, 
  validExpressions,
  onUpdateLine,
  onAddRow,
  onDeleteRow,
  onMoveRow,
  onCopyFromAbove,
  onReverseCopyFromAbove,
  onCopySingleField
}) => {
  
  const characterOptions = [
    { value: '', label: 'Không có' },
    ...characters.map(c => ({ value: c.name, label: c.name })),
  ];

  const expressionOptions = [
    { value: '', label: 'Không có' },
    ...validExpressions.map(exp => ({ value: exp, label: exp })),
  ];

  return (
    <div className="flex-1 overflow-auto custom-scrollbar bg-slate-100 md:bg-white relative h-full">
      
      {/* MOBILE CARD VIEW */}
      <div className="md:hidden p-4 flex flex-col gap-4 pb-24">
          {lines.map((line, index) => (
              <MobileCardRow 
                key={line.id} 
                line={line} 
                index={index}
                isFirst={index === 0}
                isLast={index === lines.length - 1}
                characterOptions={characterOptions}
                expressionOptions={expressionOptions}
                onUpdateLine={onUpdateLine}
                onMoveRow={onMoveRow}
                onDeleteRow={onDeleteRow}
                onCopyFromAbove={onCopyFromAbove}
                onAddRow={onAddRow}
              />
          ))}
           {lines.length === 0 && (
            <div className="text-center py-10 text-slate-400 italic">Chưa có dữ liệu.</div>
          )}
           <div className="flex justify-center pt-4">
                <button 
                    onClick={() => onAddRow(lines.length)}
                    className="w-full bg-white border border-dashed border-indigo-300 text-indigo-600 font-medium py-3 rounded-lg shadow-sm hover:bg-indigo-50"
                >
                    + Thêm dòng mới ở cuối
                </button>
            </div>
      </div>

      {/* DESKTOP TABLE VIEW */}
      <table className="w-full text-left border-collapse relative hidden md:table">
        <thead className="bg-slate-50 sticky top-0 z-20 shadow-sm">
          <tr>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-10 text-center">#</th>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-40">Nhân vật</th>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-40">Nói với</th>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-32">Biểu hiện</th>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-1/2">Văn bản gốc</th>
            <th className="p-3 border-b border-slate-200 font-semibold text-sm text-slate-600 uppercase w-28 text-center">Tác vụ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {lines.map((line, index) => (
            <tr key={line.id} className="hover:bg-slate-50/80 group relative">
              <td className="p-3 text-center text-base text-slate-400 select-none align-top pt-4">{line.stt}</td>
              
              <td className="p-2 align-top">
                <div className="flex gap-1 items-start">
                     {/* Copy Character Button */}
                     <div className="w-5 pt-1.5">
                         {index > 0 && (
                            <button 
                                onClick={() => onCopySingleField(index, 'character')}
                                className="text-slate-300 hover:text-indigo-600 transition-colors"
                                title="Copy nhân vật từ dòng trên"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
                                </svg>
                            </button>
                         )}
                     </div>
                     <select
                        value={line.character}
                        onChange={(e) => onUpdateLine(line.id, 'character', e.target.value)}
                        className="flex-1 bg-transparent text-base font-medium text-indigo-700 focus:outline-none focus:bg-white focus:ring-1 focus:ring-indigo-200 rounded p-1.5 border border-transparent hover:border-slate-200"
                        >
                        {characterOptions.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>
                </div>
              </td>
              
              <td className="p-2 align-top">
                <div className="flex gap-1 items-start">
                     {/* Copy SpeakingTo Button */}
                     <div className="w-5 pt-1.5">
                         {index > 0 && (
                            <button 
                                onClick={() => onCopySingleField(index, 'speakingTo')}
                                className="text-slate-300 hover:text-indigo-600 transition-colors"
                                title="Copy đối tượng từ dòng trên"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
                                </svg>
                            </button>
                         )}
                     </div>
                    <select
                    value={line.speakingTo}
                    onChange={(e) => onUpdateLine(line.id, 'speakingTo', e.target.value)}
                    className="flex-1 bg-transparent text-base text-slate-600 focus:outline-none focus:bg-white focus:ring-1 focus:ring-indigo-200 rounded p-1.5 border border-transparent hover:border-slate-200"
                    >
                    {characterOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                    </select>
                </div>
              </td>

              <td className="p-2 align-top">
                 <div className="flex gap-1 items-start">
                     {/* Copy Expression Button */}
                     <div className="w-5 pt-1.5">
                         {index > 0 && (
                            <button 
                                onClick={() => onCopySingleField(index, 'expression')}
                                className="text-slate-300 hover:text-indigo-600 transition-colors"
                                title="Copy biểu cảm từ dòng trên"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 13.5L12 21m0 0l-7.5-7.5M12 21V3" />
                                </svg>
                            </button>
                         )}
                     </div>
                    <select
                    value={line.expression}
                    onChange={(e) => onUpdateLine(line.id, 'expression', e.target.value)}
                    className="flex-1 bg-transparent text-sm text-slate-500 focus:outline-none focus:bg-white focus:ring-1 focus:ring-indigo-200 rounded p-1.5 border border-transparent hover:border-slate-200 italic"
                    >
                    {expressionOptions.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                    </select>
                </div>
              </td>

              <td className="p-2 align-top">
                <textarea
                    value={line.originalText}
                    onChange={(e) => onUpdateLine(line.id, 'originalText', e.target.value)}
                    className="w-full bg-transparent resize-none text-base text-slate-800 whitespace-pre-wrap focus:outline-none focus:bg-white focus:ring-1 focus:ring-indigo-200 rounded p-1.5 border border-transparent hover:border-slate-200 leading-relaxed"
                    rows={Math.max(2, Math.ceil(line.originalText.length / 60))}
                />
              </td>

              <td className="p-2 align-top text-center pt-3">
                 <div className="flex items-center justify-center gap-1 opacity-20 group-hover:opacity-100 transition-opacity bg-white/80 backdrop-blur-sm rounded p-1 shadow-sm border border-slate-100 inline-flex">
                     {/* Copy ALL config from above */}
                     <button 
                        onClick={() => onCopyFromAbove(index)}
                        disabled={index === 0}
                        title="Sao chép TẤT CẢ thông số từ dòng trên"
                        className={`p-1 rounded hover:bg-indigo-50 ${index === 0 ? 'text-slate-200 cursor-not-allowed' : 'text-indigo-600 font-bold'}`}
                     >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                            <path fillRule="evenodd" d="M10.5 3.75a6 6 0 00-5.98 6.496A5.25 5.25 0 006.75 20.25H18a4.5 4.5 0 002.206-8.423 3.75 3.75 0 00-4.125-4.125.75.75 0 01.75-.75zm5.75 7.5a.75.75 0 01.75.75v2.25h2.25a.75.75 0 010 1.5h-2.25v2.25a.75.75 0 01-1.5 0v-2.25H13.5a.75.75 0 010-1.5h2.25v-2.25a.75.75 0 01.75-.75z" clipRule="evenodd" />
                             <path d="M12 10.5v6m-3-3h6" /> 
                             <path d="M7.5 3.375c0-1.036.84-1.875 1.875-1.875h.375a3.75 3.75 0 013.75 3.75v1.875C13.5 8.161 12.66 9 11.625 9H10.5A3.75 3.75 0 016.75 5.25v-.375c0-1.036.84-1.875 1.875-1.875zM15 6.375v.75c0 1.036.84 1.875 1.875 1.875h.375a3.75 3.75 0 003.75-3.75V3.375c0-1.036-.84-1.875-1.875-1.875h-.375A3.75 3.75 0 0015 5.25v1.125zm-10.5 5.25c0-1.036.84-1.875 1.875-1.875h.375a3.75 3.75 0 013.75 3.75v1.875c0 1.036-.84 1.875-1.875 1.875H6.75a3.75 3.75 0 01-3.75-3.75V12.75c0-1.036.84-1.875 1.875-1.875z" />
                             <path d="M12 15.75a3 3 0 013-3h4.5a3 3 0 013 3v2.25a3 3 0 01-3 3H15a3 3 0 01-3-3V15.75z" />
                        </svg>
                     </button>

                     {/* Reverse Copy Button */}
                     <button 
                        onClick={() => onReverseCopyFromAbove(index)}
                        disabled={index === 0}
                        title="Sao chép đảo chiều (A nói với B -> B nói với A)"
                        className={`p-1 rounded hover:bg-indigo-50 ${index === 0 ? 'text-slate-200 cursor-not-allowed' : 'text-purple-600 font-bold'}`}
                     >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
                           <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                        </svg>
                     </button>
                     
                     <div className="flex flex-col">
                        <button 
                            onClick={() => onMoveRow(index, 'up')}
                            disabled={index === 0}
                            className={`p-0.5 rounded hover:bg-slate-100 ${index === 0 ? 'text-slate-200' : 'text-slate-500'}`}
                        >
                           <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3"><path fillRule="evenodd" d="M14.77 12.79a.75.75 0 01-1.06-.02L10 8.832 6.29 12.77a.75.75 0 11-1.08-1.04l4.25-4.5a.75.75 0 011.08 0l4.25 4.5a.75.75 0 01-.02 1.06z" clipRule="evenodd" /></svg>
                        </button>
                        <button 
                             onClick={() => onMoveRow(index, 'down')}
                             disabled={index === lines.length - 1}
                             className={`p-0.5 rounded hover:bg-slate-100 ${index === lines.length - 1 ? 'text-slate-200' : 'text-slate-500'}`}
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01-.02-1.06z" clipRule="evenodd" /></svg>
                        </button>
                     </div>

                     <button 
                        onClick={() => onDeleteRow(line.id)}
                        title="Xóa dòng"
                        className="p-1 rounded hover:bg-red-50 text-slate-300 hover:text-red-500"
                     >
                         <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                         </svg>
                     </button>

                     <button
                        onClick={() => onAddRow(index)}
                        title="Chèn dòng bên dưới"
                        className="p-1 rounded hover:bg-green-50 text-slate-300 hover:text-green-600"
                     >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                        </svg>
                     </button>
                 </div>
              </td>
            </tr>
          ))}
          
          {lines.length === 0 && (
            <tr>
                <td colSpan={6} className="py-20 text-center text-slate-400">
                    Chưa có dữ liệu. Hãy thêm script hoặc tải dự án.
                </td>
            </tr>
          )}
        </tbody>
      </table>
      
      {/* DESKTOP ADD BUTTON */}
      <div className="p-4 bg-slate-50 border-t border-slate-200 justify-center hidden md:flex">
        <button 
            onClick={() => onAddRow(lines.length)}
            className="flex items-center gap-2 text-indigo-600 font-medium text-sm hover:bg-indigo-50 px-4 py-2 rounded transition-colors"
        >
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            Thêm dòng mới ở cuối
        </button>
      </div>
    </div>
  );
};