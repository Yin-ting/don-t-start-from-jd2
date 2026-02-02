
import React from 'react';
import { ResumeData } from '../types';

interface ResumePreviewProps {
  data: ResumeData;
}

const ResumePreview: React.FC<ResumePreviewProps> = ({ data }) => {
  return (
    <div id="resume-content" className="bg-white p-12 resume-paper w-full max-w-4xl mx-auto border border-gray-100 text-slate-900 print:shadow-none print:border-none print:p-0 print:m-0 print:w-full">
      <style>{`
        @media print {
          body { background-color: white !important; }
          .no-print { display: none !important; }
          @page {
            size: A4;
            margin: 15mm;
          }
        }
      `}</style>
      <header className="border-b-2 border-slate-900 pb-4 mb-6 text-center">
        <h1 className="text-3xl font-bold uppercase tracking-widest">{data.name || 'YOUR NAME'}</h1>
        <p className="text-sm mt-1 text-slate-600 font-medium">{data.contact || 'Email | Phone | LinkedIn'}</p>
      </header>

      <section className="mb-6">
        <h2 className="text-base font-bold uppercase border-b border-slate-300 mb-2 text-slate-800">Professional Summary</h2>
        <p className="text-xs leading-relaxed text-justify">{data.professionalSummary}</p>
      </section>

      <section className="mb-6">
        <h2 className="text-base font-bold uppercase border-b border-slate-300 mb-3 text-slate-800">Experience</h2>
        {data.experience?.map((exp, idx) => (
          <div key={idx} className="mb-4 break-inside-avoid">
            <div className="flex justify-between items-baseline mb-0.5">
              <h3 className="font-bold text-sm uppercase">{exp.title}</h3>
              <span className="text-xs text-slate-500 font-medium">{exp.duration}</span>
            </div>
            <p className="text-xs font-bold text-slate-700 italic mb-1">{exp.company}</p>
            <ul className="list-disc ml-4 mt-1 text-xs space-y-1">
              {exp.highlights?.map((point, pIdx) => (
                <li key={pIdx} className="leading-snug">{point}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <section className="md:col-span-1">
          <h2 className="text-base font-bold uppercase border-b border-slate-300 mb-2 text-slate-800">Education</h2>
          {data.education?.map((edu, idx) => (
            <div key={idx} className="mb-2">
              <p className="text-xs font-bold uppercase">{edu.degree}</p>
              <p className="text-[10px] text-slate-600 leading-tight">{edu.school}, {edu.year}</p>
            </div>
          ))}
        </section>

        <section className="md:col-span-2">
          <h2 className="text-base font-bold uppercase border-b border-slate-300 mb-2 text-slate-800">Skills</h2>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {data.skills?.map((skill, idx) => (
              <span key={idx} className="text-xs whitespace-nowrap after:content-['•'] after:ml-2 after:text-slate-300 last:after:content-['']">{skill}</span>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default ResumePreview;
