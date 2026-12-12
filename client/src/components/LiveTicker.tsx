import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { Zap } from 'lucide-react';

interface TickerItem {
  id: string;
  title: string;
  organizer: string;
}

interface LiveTickerProps {
  items: TickerItem[];
}

export function LiveTicker({ items }: LiveTickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!scrollRef.current) return;

    const scroll = scrollRef.current;
    const scrollWidth = scroll.scrollWidth;
    const clientWidth = scroll.clientWidth;

    // Create seamless loop by duplicating content
    const tl = gsap.timeline({ repeat: -1 });

    tl.to(scroll, {
      x: -scrollWidth / 2,
      duration: scrollWidth / 100,
      ease: 'none',
    });

    // Pause on hover
    const handleMouseEnter = () => {
      tl.pause();
    };

    const handleMouseLeave = () => {
      tl.play();
    };

    scroll.addEventListener('mouseenter', handleMouseEnter);
    scroll.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      scroll.removeEventListener('mouseenter', handleMouseEnter);
      scroll.removeEventListener('mouseleave', handleMouseLeave);
      tl.kill();
    };
  }, []);

  // Duplicate items for seamless loop
  const displayItems = [...items, ...items];

  return (
    <div
      ref={containerRef}
      className="w-full bg-card border-t border-b border-border py-4 overflow-hidden"
    >
      <div className="flex items-center gap-4 px-4 mb-3">
        <Zap className="w-4 h-4 text-accent animate-pulse" />
        <span className="text-sm font-semibold text-accent" style={{ fontFamily: 'JetBrains Mono' }}>
          LIVE FEED
        </span>
      </div>

      <div className="overflow-hidden">
        <div
          ref={scrollRef}
          className="flex gap-6 whitespace-nowrap"
          style={{ width: 'fit-content' }}
        >
          {displayItems.map((item, index) => (
            <div
              key={`${item.id}-${index}`}
              className="flex-shrink-0 px-4 py-2 bg-background border border-border rounded-lg hover:border-accent transition-all duration-300 cursor-pointer"
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = '#5EEAD4';
                (e.currentTarget as HTMLElement).style.boxShadow = '0 0 20px rgba(94, 234, 212, 0.3)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLElement).style.borderColor = '';
                (e.currentTarget as HTMLElement).style.boxShadow = '';
              }}
            >
              <div className="text-sm font-medium text-foreground">{item.title}</div>
              <div className="text-xs text-muted-foreground" style={{ fontFamily: 'JetBrains Mono' }}>
                {item.organizer}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
