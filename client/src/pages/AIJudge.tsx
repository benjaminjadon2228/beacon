import { useState, useRef, useEffect } from 'react';
import gsap from 'gsap';
import { trpc } from '@/lib/trpc';
import { Send, Loader2, ArrowLeft } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface AIJudgePage {
  onBack: () => void;
}

export function AIJudge({ onBack }: AIJudgePage) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [skillLevel, setSkillLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const chatMutation = trpc.judge.chat.useMutation();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Animate messages on entry
  useEffect(() => {
    if (containerRef.current) {
      const newMessages = containerRef.current.querySelectorAll('[data-message]:not([data-animated])');
      newMessages.forEach((msg, index) => {
        gsap.fromTo(
          msg,
          { opacity: 0, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.4,
            ease: 'power2.out',
            delay: index * 0.05,
          }
        );
        msg.setAttribute('data-animated', 'true');
      });
    }
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim()) return;

    const userMessage: Message = { role: 'user', content: input };
    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await chatMutation.mutateAsync({
        messages: [...messages, userMessage],
        skillLevel,
      });

      const assistantMessage: Message = {
        role: 'assistant',
        content: response.message,
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage: Message = {
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <div className="border-b border-border p-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 hover:bg-background rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold" style={{ fontFamily: 'Space Grotesk' }}>
              AI Judge
            </h1>
            <p className="text-sm text-muted-foreground">Get feedback on your hackathon project</p>
          </div>
        </div>

        {/* Skill Level Selector */}
        <div className="flex gap-2">
          {(['beginner', 'intermediate', 'advanced'] as const).map((level) => (
            <button
              key={level}
              onClick={() => setSkillLevel(level)}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-all ${
                skillLevel === level
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-background border border-border text-foreground hover:border-accent'
              }`}
              style={skillLevel === level ? { boxShadow: '0 0 20px rgba(94, 234, 212, 0.3)' } : {}}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-6 space-y-4"
      >
        {messages.length === 0 && (
          <div className="flex items-center justify-center h-full text-center">
            <div>
              <h2 className="text-2xl font-bold mb-2">Welcome to AI Judge</h2>
              <p className="text-muted-foreground max-w-md">
                Describe your hackathon project idea and I'll provide constructive feedback, identify strengths and weaknesses, and suggest improvements.
              </p>
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            data-message
            className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-md px-4 py-3 rounded-lg ${
                message.role === 'user'
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-card border border-border text-foreground'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap">{message.content}</p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-card border border-border px-4 py-3 rounded-lg">
              <Loader2 className="w-5 h-5 animate-spin text-accent" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border p-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Describe your project idea..."
            disabled={isLoading}
            className="flex-1 px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder-muted-foreground focus:outline-none focus:border-accent transition-all disabled:opacity-50 focus:shadow-lg"
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading || !input.trim()}
            className="px-4 py-2 bg-accent text-accent-foreground rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg"
            onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 0 30px rgba(94, 234, 212, 0.6)')}
            onMouseLeave={(e) => (e.currentTarget.style.boxShadow = '')}
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
