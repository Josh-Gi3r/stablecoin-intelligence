import { lazy, Suspense, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const MarkdownBody = lazy(() => import('@/components/content/MarkdownBody'));
const MarkdownSkeleton = lazy(() => import('@/components/content/MarkdownSkeleton'));

interface FAQItem {
  question: string;
  answer: string;
}

interface FAQAccordionProps {
  items: FAQItem[];
}

export function FAQAccordion({ items }: FAQAccordionProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null); // All items closed by default

  const toggleItem = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  // Preprocess markdown to ensure proper paragraph spacing
  const preprocessMarkdown = (text: string): string => {
    // If text has NO newlines at all (stored as one long string), add balanced paragraph breaks
    if (!text.includes('\n')) {
      // Strategy: Group 3-4 sentences together, break at natural topic shifts
      let result = text;
      
      // First, mark potential break points after sentences
      result = result.replace(/([.!?])\s+([A-Z])/g, '$1|||$2');
      
      // Preserve abbreviations and numbers (remove markers)
      result = result.replace(/(\b[A-Z])\.\|\|\|/g, '$1. ');
      result = result.replace(/(\d+\.\d+)\|\|\|/g, '$1 ');
      
      // Convert every 3-4 markers to actual paragraph breaks
      const sentences = result.split('|||');
      const grouped = [];
      for (let i = 0; i < sentences.length; i += 3) {
        grouped.push(sentences.slice(i, i + 3).join(' '));
      }
      
      return grouped.join('\n\n').replace(/\n\n\n+/g, '\n\n');
    }
    
    // If text already has newlines, convert single to double
    return text
      .replace(/([.!?])\s*\n\s*([A-Z0-9])/g, '$1\n\n$2')
      .replace(/\n\s*\n\s*\n+/g, '\n\n');
  };

  return (
    <div className="space-y-4">
      {items.map((item, index) => (
        <div
          key={index}
          className="border-2 border-black rounded-none bg-white transition-all hover:shadow-[4px_4px_0_0_rgba(0,0,0,1)] hover:translate-x-[-2px] hover:translate-y-[-2px]"
        >
          {/* Question Header */}
          <button
            onClick={() => toggleItem(index)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-gray-50 transition-colors"
          >
            <h3 className="text-lg font-bold pr-4">{item.question}</h3>
            <ChevronDown
              size={24}
              className={`flex-shrink-0 transition-transform duration-200 ${
                openIndex === index ? 'rotate-180' : ''
              }`}
            />
          </button>

          {/* Answer Content */}
          {openIndex === index && (
            <div className="px-6 pb-6 pt-2 border-t-2 border-black">
              <div className="prose prose-lg max-w-none prose-headings:font-bold prose-h2:text-2xl prose-h2:mt-6 prose-h2:mb-4 prose-h3:text-xl prose-h3:mt-4 prose-h3:mb-3 prose-p:text-gray-700 prose-p:leading-relaxed prose-p:mb-4 prose-ul:list-disc prose-ul:ml-6 prose-ul:mb-4 prose-ol:list-decimal prose-ol:ml-6 prose-ol:mb-4 prose-li:mb-2 prose-strong:font-semibold prose-strong:text-black prose-a:text-[#00D26A] prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-4 prose-blockquote:border-[#00D26A] prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-gray-600 prose-code:bg-gray-100 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm prose-code:font-mono prose-pre:bg-gray-900 prose-pre:text-white prose-pre:p-4 prose-pre:rounded-none prose-pre:overflow-x-auto">
                <Suspense fallback={<MarkdownSkeleton />}>
                  <MarkdownBody>{preprocessMarkdown(item.answer)}</MarkdownBody>
                </Suspense>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default FAQAccordion;
