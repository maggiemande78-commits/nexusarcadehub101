import {
  AlignLeft,
  Bold,
  FileText,
  Italic,
  Menu,
  Underline,
} from 'lucide-react';
import { useState } from 'react';
import type { DecoyScreenType } from '../types';

interface DecoyScreenProps {
  type: DecoyScreenType;
  shortcutLabel: string;
  onUnlock: () => void;
}

export function DecoyScreen({ type, shortcutLabel, onUnlock }: DecoyScreenProps) {
  const [docContent, setDocContent] = useState(
    `Introduction\n\nDuring the late nineteenth century, rapid industrialization reshaped urban infrastructure, labor systems, and public education across North America and Western Europe. As rail networks connected regional markets, cities expanded quickly to accommodate manufacturing centers and incoming families.\n\nThesis Statement\n\nWhile industrial expansion drove measurable economic growth and technological innovation, it also compelled municipal governments to establish public schooling, sanitation standards, and labor protections that continue to define modern civic life.\n\nSection I: Urban Growth and Transportation\n\nCensus data between 1870 and 1910 demonstrates how streetcar lines and commuter rail altered residential geography. Working-class neighborhoods clustered near factories, whereas commercial corridors formed around central transit hubs.\n\n• Expand primary source quote from 1898 municipal report\n• Add citation for Chapter 6, p. 214\n• Double-check bibliography formatting (MLA 9th edition)`
  );

  const [expr, setExpr] = useState('y = 0.5x^2 - 2x - 1');
  const [calcValue, setCalcValue] = useState('14.5');

  if (type === 'classroom') {
    return (
      <div className="fixed inset-0 z-[100] bg-white text-[#202124] flex flex-col font-sans select-text">
        <header className="h-16 px-5 border-b border-[#dadce0] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <Menu className="w-5 h-5 text-[#5f6368]" />
            <div className="flex items-center gap-2">
              <div className="w-7 h-6 rounded bg-[#1e8e3e] border-2 border-[#fbbc04]" />
              <span className="text-xl text-[#5f6368] font-normal">Classroom</span>
            </div>
          </div>
          <button
            onClick={onUnlock}
            title={`Press ${shortcutLabel} to return`}
            className="w-8 h-8 rounded-full bg-[#1a73e8] text-white text-xs font-medium flex items-center justify-center cursor-pointer opacity-90 hover:opacity-100"
          >
            S
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6 bg-white">
          <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { title: 'AP World History', sub: 'Period 2 · Mr. Holloway', color: '#137333', due: 'Unit 4 DBQ Outline — Due Friday' },
              { title: 'Algebra II Honors', sub: 'Period 4 · Ms. Alvarez', color: '#1967d2', due: 'Quadratic Practice Set 7 — Due Tomorrow' },
              { title: 'English 11 Composition', sub: 'Period 1 · Mrs. Bennett', color: '#c5221f', due: 'Research Draft Peer Review — Due Mon' },
              { title: 'Chemistry Lab', sub: 'Period 5 · Dr. Patel', color: '#e37400', due: 'Stoichiometry Lab Report — Due Thu' },
              { title: 'Spanish III', sub: 'Period 6 · Sra. Morales', color: '#8430ce', due: 'Lectura Capítulo 5 — Due Wed' },
              { title: 'Computer Science', sub: 'Period 3 · Mr. Lin', color: '#007b83', due: 'Sorting Algorithm Notes — Completed' },
            ].map((cls) => (
              <div key={cls.title} className="rounded-lg border border-[#dadce0] overflow-hidden bg-white">
                <div className="p-4 text-white h-24 flex flex-col justify-between" style={{ backgroundColor: cls.color }}>
                  <div className="text-lg font-medium truncate">{cls.title}</div>
                  <div className="text-xs opacity-90">{cls.sub}</div>
                </div>
                <div className="p-4 h-28 flex flex-col justify-between">
                  <div>
                    <div className="text-[11px] text-[#5f6368] mb-1">Upcoming</div>
                    <div className="text-xs font-medium text-[#3c4043]">{cls.due}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'math') {
    return (
      <div className="fixed inset-0 z-[100] bg-[#f8f9fa] text-[#1f2937] flex flex-col font-sans">
        <header className="h-12 px-4 bg-[#1f6f3b] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-semibold tracking-tight text-base">Graphing Notes</span>
            <span className="text-xs opacity-80">Untitled Graph</span>
          </div>
          <button
            onClick={onUnlock}
            title={`Press ${shortcutLabel} to return`}
            className="px-3 py-1 text-xs rounded bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            Save
          </button>
        </header>
        <div className="flex-1 flex min-h-0">
          <div className="w-80 border-r border-[#d1d5db] bg-white p-3 space-y-2.5 overflow-y-auto shrink-0">
            <div className="flex items-center gap-2 p-2.5 rounded border border-[#d1d5db]">
              <span className="w-4 h-4 rounded-full bg-[#2563eb] shrink-0" />
              <input
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                className="w-full text-sm font-mono focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded border border-[#d1d5db]">
              <span className="w-4 h-4 rounded-full bg-[#dc2626] shrink-0" />
              <input
                value={calcValue}
                onChange={(e) => setCalcValue(e.target.value)}
                placeholder="f(x) = ..."
                className="w-full text-sm font-mono focus:outline-none"
              />
            </div>
            <div className="p-3 rounded bg-[#f3f4f6] text-xs font-mono text-[#374151] space-y-1">
              <div>Vertex: (2, -3)</div>
              <div>y-intercept: (0, -1)</div>
              <div>Axis of symmetry: x = 2</div>
            </div>
          </div>
          <div className="flex-1 bg-white relative flex items-center justify-center overflow-hidden">
            <svg viewBox="0 0 600 400" className="w-full h-full max-w-4xl">
              <defs>
                <pattern id="smallGrid" width="25" height="25" patternUnits="userSpaceOnUse">
                  <path d="M 25 0 L 0 0 0 25" fill="none" stroke="#e5e7eb" strokeWidth="1" />
                </pattern>
              </defs>
              <rect width="600" height="400" fill="url(#smallGrid)" />
              <line x1="0" y1="200" x2="600" y2="200" stroke="#374151" strokeWidth="1.5" />
              <line x1="300" y1="0" x2="300" y2="400" stroke="#374151" strokeWidth="1.5" />
              <path
                d="M 80 0 Q 300 420 520 0"
                fill="none"
                stroke="#2563eb"
                strokeWidth="3"
              />
              <circle cx="300" cy="210" r="4.5" fill="#dc2626" />
              <circle cx="200" cy="145" r="4.5" fill="#2563eb" />
              <circle cx="400" cy="145" r="4.5" fill="#2563eb" />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // Default: Google Docs Research Essay decoy (actually editable!)
  return (
    <div className="fixed inset-0 z-[100] bg-[#f8f9fa] text-[#202124] flex flex-col font-sans">
      <header className="px-4 py-2 bg-white border-b border-[#dadce0] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-[#4285f4] text-white flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-medium text-[#202124] leading-tight">
              Unit 4 Research Paper
            </div>
            <div className="flex items-center gap-3 text-xs text-[#5f6368] mt-0.5">
              <span>File</span>
              <span>Edit</span>
              <span>View</span>
              <span>Insert</span>
              <span>Format</span>
              <span>Tools</span>
            </div>
          </div>
        </div>

        <button
          onClick={onUnlock}
          title={`Press ${shortcutLabel} to return`}
          className="px-4 py-1.5 rounded-full bg-[#c2e7ff] text-[#001d35] text-xs font-medium cursor-pointer hover:bg-[#b1dcf7]"
        >
          Share
        </button>
      </header>

      <div className="px-4 py-1.5 bg-[#edf2fa] border-b border-[#dadce0] flex items-center gap-4 text-[#444746] shrink-0">
        <span className="text-xs px-2 py-0.5 rounded bg-white border border-[#dadce0]">Normal text</span>
        <span className="text-xs px-2 py-0.5 rounded bg-white border border-[#dadce0]">Georgia</span>
        <div className="flex items-center gap-2">
          <Bold className="w-3.5 h-3.5" />
          <Italic className="w-3.5 h-3.5" />
          <Underline className="w-3.5 h-3.5" />
          <AlignLeft className="w-3.5 h-3.5 ml-2" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-8 px-4">
        <div className="max-w-[780px] mx-auto bg-white shadow-sm border border-[#e0e0e0] min-h-[820px] px-14 py-16">
          <h1 className="font-serif text-2xl font-bold text-[#111] mb-1">
            Industrialization and Civic Reform in the Late 19th Century
          </h1>
          <p className="font-serif text-xs text-[#555] mb-8">
            AP World History · Period 2 · Draft 2
          </p>
          <textarea
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            className="w-full min-h-[600px] font-serif text-[15px] leading-[1.85] text-[#222] resize-none focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
