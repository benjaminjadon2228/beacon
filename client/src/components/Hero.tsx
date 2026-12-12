import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ChevronDown } from 'lucide-react';

interface HeroProps {
  onNavigateToJudge?: () => void;
}

export function Hero({ onNavigateToJudge }: HeroProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const radarRef = useRef<SVGSVGElement>(null);
  const sweepRef = useRef<SVGLineElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Radar sweep animation
    if (sweepRef.current) {
      gsap.fromTo(
        sweepRef.current,
        { rotation: 0 },
        {
          rotation: 360,
          duration: 4,
          repeat: -1,
          ease: 'none',
          transformOrigin: '50% 50%',
        }
      );
    }

    // Pulsing rings animation
    const rings = containerRef.current.querySelectorAll('.radar-ring');
    rings.forEach((ring, index) => {
      gsap.to(ring, {
        r: (index + 1) * 40 + 20,
        opacity: 0,
        duration: 2.5,
        repeat: -1,
        delay: index * 0.3,
        ease: 'power1.out',
      });
    });

    // Title reveal animation
    if (titleRef.current) {
      gsap.fromTo(
        titleRef.current,
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: 'power2.out',
          delay: 0.2,
        }
      );
    }

    // Subtitle reveal animation
    if (subtitleRef.current) {
      gsap.fromTo(
        subtitleRef.current,
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.8,
          ease: 'power2.out',
          delay: 0.4,
        }
      );
    }

    // Floating particles
    const particles = containerRef.current.querySelectorAll('.particle');
    particles.forEach((particle, index) => {
      const x = Math.random() * 100 - 50;
      const y = Math.random() * 100 - 50;
      const duration = 3 + Math.random() * 2;

      gsap.to(particle, {
        x: x,
        y: y,
        opacity: 0.3,
        duration: duration,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
        delay: index * 0.1,
      });
    });
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full min-h-screen bg-background overflow-hidden flex items-center justify-center beacon-grid-bg"
    >
      {/* Animated radar */}
      <div className="absolute inset-0 flex items-center justify-center">
        <svg
          ref={radarRef}
          width="400"
          height="400"
          viewBox="0 0 400 400"
          className="opacity-20"
        >
          {/* Pulsing rings */}
          <circle
            className="radar-ring"
            cx="200"
            cy="200"
            r="40"
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="1"
          />
          <circle
            className="radar-ring"
            cx="200"
            cy="200"
            r="40"
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="1"
          />
          <circle
            className="radar-ring"
            cx="200"
            cy="200"
            r="40"
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="1"
          />

          {/* Radar sweep */}
          <line
            ref={sweepRef}
            x1="200"
            y1="200"
            x2="200"
            y2="50"
            stroke="#5EEAD4"
            strokeWidth="2"
            opacity="0.8"
          />

          {/* Center dot */}
          <circle cx="200" cy="200" r="4" fill="#5EEAD4" />
        </svg>

        {/* Floating particles */}
        {[...Array(12)].map((_, i) => (
          <div
            key={i}
            className="particle absolute w-1 h-1 bg-accent rounded-full"
            style={{
              left: `${50 + Math.cos((i / 12) * Math.PI * 2) * 80}%`,
              top: `${50 + Math.sin((i / 12) * Math.PI * 2) * 80}%`,
            }}
          />
        ))}
      </div>

      {/* Content */}
      <div className="relative z-10 text-center px-4 max-w-2xl">
        <h1
          ref={titleRef}
          className="text-6xl md:text-7xl font-bold mb-6 text-foreground"
          style={{ fontFamily: 'Space Grotesk, sans-serif' }}
        >
          Beacon
        </h1>

        <p
          ref={subtitleRef}
          className="text-xl md:text-2xl text-muted-foreground mb-8"
          style={{ fontFamily: 'Inter, sans-serif' }}
        >
          Discover hackathons from across the internet. Your radar for the next great opportunity.
        </p>

        <div className="flex gap-4 justify-center">
          <button className="px-8 py-3 bg-accent text-accent-foreground rounded-lg font-semibold transition-all duration-300" onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 0 30px rgba(94, 234, 212, 0.6)')} onMouseLeave={(e) => (e.currentTarget.style.boxShadow = '')}>
            Explore Hackathons
          </button>
          <button onClick={() => onNavigateToJudge?.()} className="px-8 py-3 border border-accent text-accent rounded-lg font-semibold hover:bg-accent/10 transition-all duration-300">
            AI Judge
          </button>
        </div>
      </div>

      {/* Scroll indicator */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 animate-bounce">
        <ChevronDown className="w-6 h-6 text-accent" />
      </div>
    </div>
  );
}
