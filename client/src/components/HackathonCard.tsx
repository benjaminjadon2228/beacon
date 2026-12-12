import { useRef, useEffect, useState } from 'react';
import gsap from 'gsap';
import { Heart, ExternalLink } from 'lucide-react';

interface HackathonCardProps {
  id: number;
  title: string;
  organizer: string;
  prizePool?: string;
  deadline?: string;
  location?: string;
  mode: 'online' | 'in-person' | 'hybrid';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  tags: string[];
  url: string;
  isFavorited?: boolean;
  onFavoriteToggle?: (id: number) => void;
}

export function HackathonCard({
  id,
  title,
  organizer,
  prizePool,
  deadline,
  location,
  mode,
  difficulty,
  tags,
  url,
  isFavorited,
  onFavoriteToggle,
}: HackathonCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!isHovered) return;

      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * 10;
      const rotateY = ((centerX - x) / centerX) * 10;

      gsap.to(card, {
        rotationX: rotateX,
        rotationY: rotateY,
        transformPerspective: 1000,
        duration: 0.3,
        overwrite: 'auto',
      });
    };

    const handleMouseLeave = () => {
      gsap.to(card, {
        rotationX: 0,
        rotationY: 0,
        duration: 0.5,
        ease: 'power2.out',
      });
    };

    if (isHovered) {
      window.addEventListener('mousemove', handleMouseMove);
      card.addEventListener('mouseleave', handleMouseLeave);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      card.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [isHovered]);

  const difficultyColor = {
    beginner: 'bg-green-500/20 text-green-300 border-green-500/30',
    intermediate: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
    advanced: 'bg-red-500/20 text-red-300 border-red-500/30',
  };

  const modeColor = {
    online: 'bg-blue-500/20 text-blue-300',
    'in-person': 'bg-purple-500/20 text-purple-300',
    hybrid: 'bg-pink-500/20 text-pink-300',
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return 'TBA';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  return (
    <div
      ref={cardRef}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="beacon-card beacon-card-hover group"
      style={{
        transformStyle: 'preserve-3d',
        perspective: '1000px',
      }}
    >
      {/* Card content */}
      <div className="p-6 h-full flex flex-col">
        {/* Header with favorite button */}
        <div className="flex justify-between items-start mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-bold text-foreground mb-1 line-clamp-2">{title}</h3>
            <p className="text-sm text-muted-foreground">{organizer}</p>
          </div>
          <button
            onClick={() => onFavoriteToggle?.(id)}
            className="ml-2 p-2 hover:bg-accent/20 rounded-lg transition-colors"
          >
            <Heart
              className={`w-5 h-5 ${isFavorited ? 'fill-accent text-accent' : 'text-muted-foreground'}`}
            />
          </button>
        </div>

        {/* Prize and deadline */}
        {(prizePool || deadline) && (
          <div className="grid grid-cols-2 gap-3 mb-4 text-sm">
            {prizePool && (
              <div className="bg-background/50 p-2 rounded">
                <div className="text-xs text-muted-foreground">Prize Pool</div>
                <div className="font-semibold text-accent">{prizePool}</div>
              </div>
            )}
            {deadline && (
              <div className="bg-background/50 p-2 rounded">
                <div className="text-xs text-muted-foreground">Deadline</div>
                <div className="font-semibold text-foreground">{formatDate(deadline)}</div>
              </div>
            )}
          </div>
        )}

        {/* Location */}
        {location && (
          <p className="text-sm text-muted-foreground mb-4">📍 {location}</p>
        )}

        {/* Tags and badges */}
        <div className="flex flex-wrap gap-2 mb-4">
          <span className={`px-2 py-1 rounded text-xs font-medium border ${difficultyColor[difficulty]}`}>
            {difficulty}
          </span>
          <span className={`px-2 py-1 rounded text-xs font-medium ${modeColor[mode]}`}>
            {mode}
          </span>
          {tags.slice(0, 2).map((tag) => (
            <span key={tag} className="px-2 py-1 rounded text-xs bg-background/50 text-foreground border border-border">
              {tag}
            </span>
          ))}
        </div>

        {/* CTA Button */}
        <div className="mt-auto">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full px-4 py-2 bg-accent text-accent-foreground rounded-lg font-semibold transition-all duration-300 group-hover:scale-105 hover:shadow-lg"
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 30px rgba(94, 234, 212, 0.6)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = '';
            }}
          >
            View Hackathon
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}
