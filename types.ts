
export enum TranslationStatus {
  IDLE = 'IDLE',
  PARSING = 'PARSING',
  TRANSLATING = 'TRANSLATING',
  POLISHING = 'POLISHING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
  RETRANSLATING = 'RETRANSLATING'
}

export enum ImageProcessStatus {
  IDLE = 'IDLE',
  OCR_PROCESSING = 'OCR_PROCESSING',
  OCR_COMPLETED = 'OCR_COMPLETED',
  TRANSLATING = 'TRANSLATING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface ScriptLine {
  id: string;
  stt: number;
  character: string;
  speakingTo: string;
  expression: string;
  originalText: string;
  literalTranslation: string; // Kept for internal logic but hidden from UI
  polishedTranslation: string;
}

export interface Character {
  id: string;
  name: string;
}

export interface RelationshipDef {
  id: string;
  content: string; // Free text description
}

export interface HonorificDef {
  id: string;
  charId: string;    // Subject (Who is speaking)
  targetId: string;  // Object (Who they are speaking to)
  call: string;      // "Gọi..." (e.g., đại ca, anh hai)
  self: string;      // "Xưng..." (e.g., đệ, em)
}

export interface ProjectSettings {
  genre: string;
  tone: string;
  context: string; // New field for general context (Bối cảnh)
  requirements: string;
  validExpressions: string[];
}

export interface FullScriptData {
  settings: ProjectSettings;
  characters: Character[];
  relationships: RelationshipDef[];
  honorifics: HonorificDef[];
  lines: ScriptLine[];
}

export interface ComicPage {
  id: string;
  file: File;
  previewUrl: string;
  ocrText: string;
  translatedText: string;
  status: ImageProcessStatus;
  error?: string;
}

export interface AnalysisResult {
  summary: string;
  characters: string;
  context: string;
  honorifics: string; // New field for detailed honorifics analysis
}

export interface GoogleDriveFile {
  id: string;
  name: string;
  modifiedTime?: string;
  mimeType?: string;
}
