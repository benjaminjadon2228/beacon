import { useState } from 'react';
import { X } from 'lucide-react';

interface FilterBarProps {
  onFiltersChange: (filters: {
    source?: string;
    mode?: string;
    difficulty?: string;
    search?: string;
  }) => void;
}

export function FilterBar({ onFiltersChange }: FilterBarProps) {
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<Record<string, string>>({});

  const sources = ['devpost', 'google-search', 'community'];
  const modes = ['online', 'in-person', 'hybrid'];
  const difficulties = ['beginner', 'intermediate', 'advanced'];

  const handleFilterClick = (category: string, value: string) => {
    const newFilters = { ...activeFilters };

    if (newFilters[category] === value) {
      delete newFilters[category];
    } else {
      newFilters[category] = value;
    }

    setActiveFilters(newFilters);
    onFiltersChange(newFilters);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearch(value);
    onFiltersChange({ ...activeFilters, search: value });
  };

  const clearFilters = () => {
    setSearch('');
    setActiveFilters({});
    onFiltersChange({});
  };

  const FilterChip = ({ label, isActive, onClick }: { label: string; isActive: boolean; onClick: () => void }) => (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
        isActive
          ? 'bg-accent text-accent-foreground'
          : 'bg-background border border-border text-foreground hover:border-accent'
      }`}
      style={isActive ? { boxShadow: '0 0 20px rgba(94, 234, 212, 0.3)' } : {}}
    >
      {label}
    </button>
  );

  return (
    <div className="w-full bg-card border-b border-border p-6 space-y-4">
      {/* Search bar */}
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Search hackathons..."
          value={search}
          onChange={handleSearchChange}
          className="flex-1 px-4 py-2 bg-background border border-border rounded-lg text-foreground placeholder-muted-foreground focus:outline-none focus:border-accent transition-all focus:shadow-lg"
          style={{ '--tw-ring-color': '#5EEAD4' } as any}
        />
        {(search || Object.keys(activeFilters).length > 0) && (
          <button
            onClick={clearFilters}
            className="px-4 py-2 bg-background border border-border rounded-lg hover:border-destructive hover:text-destructive transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Filter categories */}
      <div className="space-y-3">
        {/* Source filters */}
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 block">
            Source
          </label>
          <div className="flex flex-wrap gap-2">
            {sources.map((source) => (
              <FilterChip
                key={source}
                label={source.replace('-', ' ')}
                isActive={activeFilters.source === source}
                onClick={() => handleFilterClick('source', source)}
              />
            ))}
          </div>
        </div>

        {/* Mode filters */}
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 block">
            Mode
          </label>
          <div className="flex flex-wrap gap-2">
            {modes.map((mode) => (
              <FilterChip
                key={mode}
                label={mode.replace('-', ' ')}
                isActive={activeFilters.mode === mode}
                onClick={() => handleFilterClick('mode', mode)}
              />
            ))}
          </div>
        </div>

        {/* Difficulty filters */}
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 block">
            Difficulty
          </label>
          <div className="flex flex-wrap gap-2">
            {difficulties.map((difficulty) => (
              <FilterChip
                key={difficulty}
                label={difficulty}
                isActive={activeFilters.difficulty === difficulty}
                onClick={() => handleFilterClick('difficulty', difficulty)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
