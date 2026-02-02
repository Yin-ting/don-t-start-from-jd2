
export interface Experience {
  title: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface Education {
  degree: string;
  school: string;
  year: string;
}

export interface StructuredExperience {
  summary: string;
  workHistory: Experience[];
  education: Education[];
  skills: string[];
}

export interface ResumeData {
  name: string;
  contact: string;
  professionalSummary: string;
  experience: Experience[];
  education: Education[];
  skills: string[];
}

export interface DiagnosisResult {
  reason: string;
  impact: string;
  action: string;
  severity: 'Fatal' | 'Important' | 'Minor';
}

export interface FitCheckResult {
  score: number;
  dnaVsRequirements: { dna: string; requirement: string }[];
  whyMatches: string[];
  gaps: { 
    requirement: string; 
    missingEvidence: string; 
    actionableAdvice: string; 
  }[];
  conclusion: 'Go for it' | 'Stretch goal' | 'Pivot needed';
  alternativeRoles: string[];
}

export enum Step {
  BRAINSTORM = 0,
  REVIEW_DOC = 1,
  JD_ANALYSIS = 2,
  FIT_CHECK = 3,
  DIAGNOSIS = 4,
  FINAL_POLISH = 5
}

export type InputMethod = 'text' | 'file';
export type Language = 'en' | 'zh';
