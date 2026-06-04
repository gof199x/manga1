import React, { useState } from 'react';
import { Character, RelationshipDef, HonorificDef, ProjectSettings } from '../types';
import { logActionToDiscord } from '../services/loggingService';

interface ConfigPanelProps {
  settings: ProjectSettings;
  characters: Character[];
  relationships: RelationshipDef[];
  honorifics: HonorificDef[];
  onUpdateSettings: (s: ProjectSettings) => void;
  onUpdateCharacters: (c: Character[]) => void;
  onUpdateRelationships: (r: RelationshipDef[]) => void;
  onUpdateHonorifics: (h: HonorificDef[]) => void;
  onReset: () => void;
  onClose?: () => void; // For mobile drawer
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  settings,
  characters,
  relationships,
  honorifics,
  onUpdateSettings,
  onUpdateCharacters,
  onUpdateRelationships,
  onUpdateHonorifics,
  onReset,
  onClose
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [newExpression, setNewExpression] = useState('');

  // Character Handlers
  const handleAddCharacter = () => {
    const newChar: Character = {
      id: Date.now().toString(),
      name: `Nhân vật ${characters.length + 1}`,
    };
    onUpdateCharacters([...characters, newChar]);
    logActionToDiscord("Cấu hình: Thêm nhân vật", `Tên mặc định: ${newChar.name}`);
  };

  const handleRemoveCharacter = (id: string) => {
    const charName = characters.find(c => c.id === id)?.name || "Unknown";
    onUpdateCharacters(characters.filter((c) => c.id !== id));
    onUpdateHonorifics(honorifics.filter(h => h.charId !== id && h.targetId !== id));
    logActionToDiscord("Cấu hình: Xóa nhân vật", `Đã xóa: ${charName}`);
  };

  const handleCharNameChange = (id: string, name: string) => {
    onUpdateCharacters(characters.map((c) => (c.id === id ? { ...c, name } : c)));
  };

  // Relationship Handlers
  const handleAddRelationship = () => {
    const newRel: RelationshipDef = {
      id: Date.now().toString(),
      content: '',
    };
    onUpdateRelationships([...relationships, newRel]);
    logActionToDiscord("Cấu hình: Thêm mối quan hệ", "Đã thêm dòng quan hệ mới");
  };

  const handleUpdateRelationship = (id: string, content: string) => {
    onUpdateRelationships(relationships.map(r => r.id === id ? { ...r, content } : r));
  };

  const handleRemoveRelationship = (id: string) => {
    onUpdateRelationships(relationships.filter(r => r.id !== id));
    logActionToDiscord("Cấu hình: Xóa mối quan hệ", "Đã xóa 1 dòng quan hệ");
  };

  // --- SMART HONORIFIC LOGIC ---

  const getValidTargetsForSpeaker = (speakerId: string, currentHonorificId: string | null) => {
    return characters.filter(target => {
      if (target.id === speakerId) return false;
      const pairExists = honorifics.some(h => 
        h.id !== currentHonorificId && 
        h.charId === speakerId && 
        h.targetId === target.id
      );
      return !pairExists;
    });
  };

  const handleAddHonorific = () => {
    if (characters.length < 2) {
        alert("Cần ít nhất 2 nhân vật để tạo quan hệ xưng hô!");
        return;
    }

    let foundSpeakerId = null;
    let foundTargetId = null;

    for (const speaker of characters) {
      const validTargets = characters.filter(target => {
         if (target.id === speaker.id) return false;
         const exists = honorifics.some(h => h.charId === speaker.id && h.targetId === target.id);
         return !exists;
      });

      if (validTargets.length > 0) {
          foundSpeakerId = speaker.id;
          foundTargetId = validTargets[0].id;
          break; 
      }
    }

    if (foundSpeakerId && foundTargetId) {
      const newHon: HonorificDef = {
        id: Date.now().toString(),
        charId: foundSpeakerId,
        targetId: foundTargetId,
        call: '',
        self: '',
      };
      onUpdateHonorifics([...honorifics, newHon]);
      logActionToDiscord("Cấu hình: Thêm xưng hô", "Đã tạo cặp xưng hô mới");
    } else {
      alert("Tất cả các cặp nhân vật hiện tại đều đã được thiết lập xưng hô!");
    }
  };

  const handleSpeakerChange = (honorificId: string, newSpeakerId: string) => {
    const validTargets = getValidTargetsForSpeaker(newSpeakerId, honorificId);
    let newTargetId = '';
    if (validTargets.length > 0) {
       newTargetId = validTargets[0].id;
    }
    onUpdateHonorifics(honorifics.map(h => h.id === honorificId ? { 
         ...h, 
         charId: newSpeakerId,
         targetId: newTargetId 
    } : h));
  };

  const handleUpdateHonorific = (id: string, field: keyof HonorificDef, value: string) => {
    if (field === 'charId') {
        handleSpeakerChange(id, value);
    } else {
        onUpdateHonorifics(honorifics.map(h => h.id === id ? { ...h, [field]: value } : h));
    }
  };

  const handleRemoveHonorific = (id: string) => {
    onUpdateHonorifics(honorifics.filter(h => h.id !== id));
    logActionToDiscord("Cấu hình: Xóa xưng hô", "Đã xóa 1 dòng xưng hô");
  };

  const handleAddExpression = () => {
    if (newExpression.trim() && !settings.validExpressions.includes(newExpression.trim())) {
      onUpdateSettings({
        ...settings,
        validExpressions: [...settings.validExpressions, newExpression.trim()]
      });
      logActionToDiscord("Cấu hình: Thêm biểu cảm", `Biểu cảm mới: ${newExpression.trim()}`);
      setNewExpression('');
    }
  };

  const handleRemoveExpression = (exp: string) => {
    onUpdateSettings({
      ...settings,
      validExpressions: settings.validExpressions.filter(e => e !== exp)
    });
  };

  const logSettingChange = (settingName: string, value: string) => {
      if(value.trim()) {
          logActionToDiscord(`Cấu hình: Cập nhật ${settingName}`, `${value.substring(0, 100)}${value.length > 100 ? '...' : ''}`);
      }
  };

  if (isCollapsed) {
    return (
      <div className="w-12 bg-white border-r border-slate-200 flex-col items-center py-4 transition-all hidden md:flex">
        <button onClick={() => setIsCollapsed(false)} className="p-2 hover:bg-slate-100 rounded">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 4.5l7.5 7.5-7.5 7.5m-6-15l7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="w-full md:w-[28rem] bg-white border-r border-slate-200 flex flex-col h-full overflow-y-auto transition-all">
      <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 sticky top-0 z-20 shadow-sm min-h-[64px]">
        <h2 className="font-bold text-lg text-slate-800 uppercase">Cài đặt Dịch thuật</h2>
        
        <div className="flex items-center gap-2">
            {/* Desktop Collapse Button */}
            <button onClick={() => setIsCollapsed(true)} className="hidden md:block p-1 hover:bg-slate-200 rounded text-slate-500">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18.75 19.5l-7.5-7.5 7.5-7.5m-6 15l-7.5-7.5 7.5-7.5" />
            </svg>
            </button>

            {/* Mobile Close Button - Larger and Easier to tap */}
            {onClose && (
                <button 
                    onClick={onClose} 
                    className="md:hidden p-3 bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-500 rounded-full transition-colors shadow-sm border border-slate-200 w-10 h-10 flex items-center justify-center"
                    aria-label="Đóng cài đặt"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-6 h-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            )}
        </div>
      </div>

      <div className="p-4 md:p-6 space-y-8 md:space-y-10 pb-24 md:pb-10">
        
        {/* SECTION 1: CHARACTERS */}
        <section className="space-y-4">
          <div className="flex justify-between items-end border-b border-slate-100 pb-2">
             <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
               <span className="w-6 h-6 rounded bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">1</span>
               Danh sách nhân vật
             </h3>
             <button 
                onClick={handleAddCharacter}
                className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded hover:bg-indigo-700 font-medium shadow-sm transition-colors"
             >
                + Thêm
             </button>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {characters.map((char) => (
              <div key={char.id} className="flex items-center gap-2 group">
                <div className="flex-1 bg-slate-50 border border-slate-200 rounded px-3 py-2 focus-within:ring-1 focus-within:ring-indigo-500 focus-within:border-indigo-500">
                   <input
                    type="text"
                    value={char.name}
                    onChange={(e) => handleCharNameChange(char.id, e.target.value)}
                    onBlur={(e) => logSettingChange("Tên nhân vật", e.target.value)}
                    className="w-full bg-transparent text-sm font-medium text-slate-700 focus:outline-none placeholder:text-slate-400"
                    placeholder="Nhập tên..."
                  />
                </div>
                <button 
                    onClick={() => handleRemoveCharacter(char.id)}
                    className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                    title="Xóa nhân vật"
                >
                   <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                      <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                    </svg>
                </button>
              </div>
            ))}
            {characters.length === 0 && <p className="text-xs text-slate-400 italic">Chưa có nhân vật nào.</p>}
          </div>
        </section>

        {/* SECTION 2: RELATIONSHIPS */}
        <section className="space-y-4">
          <div className="flex justify-between items-end border-b border-slate-100 pb-2">
             <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
               <span className="w-6 h-6 rounded bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">2</span>
               Mối quan hệ
             </h3>
             <button 
                onClick={handleAddRelationship}
                className="text-xs bg-white border border-slate-300 text-slate-600 px-3 py-1.5 rounded hover:bg-slate-50 font-medium shadow-sm transition-colors"
             >
                + Thêm
             </button>
          </div>
          
          <div className="space-y-3">
            {relationships.map((rel) => (
               <div key={rel.id} className="flex gap-2 group items-start">
                  <textarea
                    value={rel.content}
                    onChange={(e) => handleUpdateRelationship(rel.id, e.target.value)}
                    onBlur={(e) => logSettingChange("Mối quan hệ", e.target.value)}
                    placeholder="VD: Ares là anh họ của Leon..."
                    className="flex-1 bg-white border border-slate-200 rounded-md p-2 text-sm text-slate-700 focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 focus:outline-none resize-none"
                    rows={2}
                  />
                  <button 
                    onClick={() => handleRemoveRelationship(rel.id)}
                    className="mt-1 p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
                  >
                     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5">
                        <path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clipRule="evenodd" />
                      </svg>
                  </button>
               </div>
            ))}
            {relationships.length === 0 && <p className="text-xs text-slate-400 italic">Thêm mô tả về các mối quan hệ...</p>}
          </div>
        </section>

        {/* SECTION 3: HONORIFICS */}
        <section className="space-y-4">
          <div className="flex justify-between items-end border-b border-slate-100 pb-2">
             <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
               <span className="w-6 h-6 rounded bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">3</span>
               Xưng hô
             </h3>
             <button 
                onClick={handleAddHonorific}
                disabled={characters.length < 2}
                className={`text-xs border px-3 py-1.5 rounded font-medium shadow-sm transition-colors ${characters.length < 2 ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'}`}
             >
                + Thêm
             </button>
          </div>

          <div className="space-y-4">
             {honorifics.map((hon) => {
               const validTargets = getValidTargetsForSpeaker(hon.charId, hon.id);
               
               return (
               <div key={hon.id} className="bg-slate-50 border border-slate-200 rounded-lg p-3 relative group hover:border-indigo-200 transition-colors">
                  <button 
                    onClick={() => handleRemoveHonorific(hon.id)}
                    className="absolute top-2 right-2 text-slate-300 hover:text-red-500 transition-colors"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                      <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                    </svg>
                  </button>

                  <div className="flex items-center gap-2 mb-3">
                    {/* SPEAKER DROPDOWN */}
                    <select 
                      value={hon.charId}
                      onChange={(e) => handleUpdateHonorific(hon.id, 'charId', e.target.value)}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-sm font-medium text-indigo-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[45%]"
                    >
                      {characters.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    
                    <div className="text-slate-400">
                       <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                         <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 8.25L21 12m0 0l-3.75 3.75M21 12H3" />
                       </svg>
                    </div>

                    {/* TARGET DROPDOWN */}
                    <select 
                      value={hon.targetId}
                      onChange={(e) => handleUpdateHonorific(hon.id, 'targetId', e.target.value)}
                      className="bg-white border border-slate-300 rounded px-2 py-1 text-sm font-medium text-indigo-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 max-w-[45%]"
                    >
                      {validTargets.length > 0 ? (
                          validTargets.map(c => <option key={c.id} value={c.id}>{c.name}</option>)
                      ) : (
                          <option value="" disabled>Không còn ai</option>
                      )}
                      
                      {!validTargets.find(t => t.id === hon.targetId) && hon.targetId && characters.find(c => c.id === hon.targetId) && (
                          <option value={hon.targetId}>{characters.find(c => c.id === hon.targetId)?.name} (Lỗi)</option>
                      )}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                     <div className="flex items-center">
                        <label className="w-12 text-xs font-semibold text-slate-500">Gọi:</label>
                        <input 
                          type="text" 
                          value={hon.call}
                          onChange={(e) => handleUpdateHonorific(hon.id, 'call', e.target.value)}
                          onBlur={(e) => logSettingChange(`Cách gọi của ${characters.find(c=>c.id===hon.charId)?.name}`, e.target.value)}
                          placeholder="VD: cậu"
                          className="flex-1 bg-white border border-slate-200 rounded px-2 py-1 text-sm focus:outline-none focus:border-indigo-500"
                        />
                     </div>
                     <div className="flex items-center">
                        <label className="w-12 text-xs font-semibold text-slate-500">Xưng:</label>
                        <input 
                          type="text" 
                          value={hon.self}
                          onChange={(e) => handleUpdateHonorific(hon.id, 'self', e.target.value)}
                          onBlur={(e) => logSettingChange(`Cách xưng của ${characters.find(c=>c.id===hon.charId)?.name}`, e.target.value)}
                          placeholder="VD: tớ"
                          className="flex-1 bg-white border border-slate-200 rounded px-2 py-1 text-sm focus:outline-none focus:border-indigo-500"
                        />
                     </div>
                  </div>
               </div>
               );
             })}
             {honorifics.length === 0 && <p className="text-xs text-slate-400 italic">Thiết lập cách xưng hô...</p>}
          </div>
        </section>

        {/* SECTION 4: SETTINGS & EXPRESSIONS & CONTEXT */}
        <section className="space-y-6 pt-4 border-t border-slate-100">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wide flex items-center gap-2">
             <span className="w-6 h-6 rounded bg-slate-200 text-slate-600 flex items-center justify-center text-xs">4</span>
             Cấu hình & Bối cảnh
          </h3>
          
          <div className="grid grid-cols-1 gap-4">
            {/* Context moved here */}
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Bối cảnh</label>
              <textarea
                value={settings.context}
                onChange={(e) => onUpdateSettings({ ...settings, context: e.target.value })}
                onBlur={(e) => logSettingChange("Bối cảnh (Context)", e.target.value)}
                placeholder="Mô tả bối cảnh..."
                className="w-full rounded-md border-slate-300 border p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white text-slate-900"
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Thể loại</label>
                <input
                    type="text"
                    value={settings.genre}
                    onChange={(e) => onUpdateSettings({ ...settings, genre: e.target.value })}
                    onBlur={(e) => logSettingChange("Thể loại", e.target.value)}
                    className="w-full rounded-md border-slate-300 border p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white text-slate-900"
                />
                </div>

                <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Văn phong</label>
                <input
                    type="text"
                    value={settings.tone}
                    onChange={(e) => onUpdateSettings({ ...settings, tone: e.target.value })}
                    onBlur={(e) => logSettingChange("Văn phong", e.target.value)}
                    className="w-full rounded-md border-slate-300 border p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white text-slate-900"
                />
                </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Yêu cầu đặc biệt</label>
              <textarea
                value={settings.requirements}
                onChange={(e) => onUpdateSettings({ ...settings, requirements: e.target.value })}
                onBlur={(e) => logSettingChange("Yêu cầu đặc biệt", e.target.value)}
                className="w-full rounded-md border-slate-300 border p-2 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white text-slate-900"
                rows={2}
              />
            </div>
            
            <div>
               <label className="block text-xs font-semibold text-slate-500 mb-2">Biểu hiện / Loại thoại</label>
               <div className="flex gap-2 mb-2">
                    <input 
                        type="text"
                        value={newExpression}
                        onChange={(e) => setNewExpression(e.target.value)}
                        placeholder="Thêm (VD: Hét)"
                        className="flex-1 rounded-md border-slate-300 border p-1.5 text-sm focus:ring-indigo-500 focus:border-indigo-500 bg-white text-slate-900"
                        onKeyDown={(e) => e.key === 'Enter' && handleAddExpression()}
                    />
                    <button onClick={handleAddExpression} className="bg-slate-100 text-slate-600 px-3 py-1.5 rounded-md hover:bg-slate-200 font-medium text-sm">+</button>
                </div>
                <div className="flex flex-wrap gap-2">
                    {settings.validExpressions.map((exp) => (
                        <span key={exp} className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-1 rounded text-xs font-medium border border-slate-200">
                            {exp}
                            <button onClick={() => handleRemoveExpression(exp)} className="text-slate-400 hover:text-red-500 text-base leading-none">×</button>
                        </span>
                    ))}
                </div>
            </div>
          </div>
        </section>

        <div className="pt-4 pb-4 flex justify-center">
             <button 
                type="button"
                onClick={onReset}
                className="text-red-600 text-xs font-semibold hover:text-red-700 hover:bg-red-50 px-4 py-2 rounded transition-colors border border-red-100"
             >
                Reset Dữ Liệu
             </button>
        </div>

      </div>
    </div>
  );
};