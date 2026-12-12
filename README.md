# Beacon — Hackathon Aggregator

A dark, radar/signal-themed discovery platform for hackathons, buildathons, and coding competitions. Beacon aggregates listings from Devpost, Google Custom Search, and community submissions, displaying them in a beautiful live feed with premium GSAP animations and an AI Judge chatbot.

## Features

### 🎯 Core Features

- **Aggregated Feed**: Responsive grid of hackathon cards with 3D tilt effects and premium animations
- **Live Ticker**: Infinite marquee showing incoming hackathons with GSAP-driven smooth scrolling
- **Advanced Filtering**: Filter by source (Devpost, Google Search, Community), mode (online/in-person/hybrid), difficulty level, and search
- **AI Judge**: Full-page conversational interface powered by Claude for project evaluation and feedback
- **Community Submissions**: Users can submit hackathon URLs for extraction and admin approval
- **Favorites/Bookmarks**: Authenticated users can save hackathons for later
- **Admin Panel**: Review and approve/reject community submissions
- **Manus OAuth**: Secure authentication with persistent sessions

### ✨ Design & Animation

- **Dark Radar Aesthetic**: Near-black background (#0B0E11) with cyan accents (#5EEAD4)
- **GSAP Animations**:
  - Rotating radar sweep with pulsing concentric rings
  - 3D card tilt on mouse movement
  - Staggered grid entrance animations using Flip plugin
  - Magnetic hover effects on filter chips
  - Seamless infinite marquee for live ticker
  - Smooth page transitions between Home and AI Judge
- **Typography**: Space Grotesk (headings), Inter (body), JetBrains Mono (metadata)
- **Grid Background**: Subtle cyan grid pattern for technical aesthetic

## Tech Stack

### Frontend
- **React 18** + Vite
- **Tailwind CSS 4** with custom design system
- **GSAP 3** with ScrollTrigger, Flip, CustomEase plugins
- **lucide-react** for icons
- **tRPC** for type-safe API calls

### Backend
- **Node.js** + Express (ES modules)
- **MySQL/TiDB** database with Drizzle ORM
- **Anthropic Claude API** for AI features
- **node-cron** for scheduled ingestion
- **Cheerio** + node-fetch for URL extraction
- **Manus OAuth** for authentication

### Data Sources
- Devpost public JSON API
- Google Custom Search JSON API
- Community-submitted URLs (extracted via Cheerio)

## Environment Variables

### Required
```bash
ANTHROPIC_API_KEY          # Claude API key for AI Judge and extraction
DATABASE_URL               # MySQL/TiDB connection string
JWT_SECRET                 # Session signing secret
VITE_APP_ID               # Manus OAuth app ID
OAUTH_SERVER_URL          # Manus OAuth server URL
VITE_OAUTH_PORTAL_URL     # Manus login portal URL
```

### Optional
```bash
GOOGLE_SEARCH_API_KEY     # Google Custom Search API key
GOOGLE_SEARCH_ENGINE_ID   # Google Custom Search engine ID
```

## Getting Started

### Installation

```bash
# Install dependencies
pnpm install

# Set up database schema
pnpm db:push

# Start development server
pnpm dev
```

The app will be available at `http://localhost:3000`

### Building for Production

```bash
# Build frontend and backend
pnpm build

# Start production server
pnpm start
```

## API Endpoints

### Hackathons
- `GET /api/trpc/hackathons.list` - List hackathons with filters
- `GET /api/trpc/hackathons.byId` - Get single hackathon

### Submissions
- `POST /api/trpc/submissions.create` - Submit new hackathon (protected)
- `GET /api/trpc/submissions.pending` - List pending submissions (admin only)
- `PATCH /api/trpc/submissions.approve` - Approve submission (admin only)
- `PATCH /api/trpc/submissions.reject` - Reject submission (admin only)

### Favorites
- `POST /api/trpc/favorites.add` - Add favorite (protected)
- `POST /api/trpc/favorites.remove` - Remove favorite (protected)
- `GET /api/trpc/favorites.check` - Check if favorited (protected)
- `GET /api/trpc/favorites.list` - List user's favorites (protected)

### AI Judge
- `POST /api/trpc/judge.evaluate` - One-shot project evaluation
- `POST /api/trpc/judge.chat` - Conversational AI feedback

## Database Schema

### Users
- `id` - Primary key
- `openId` - Manus OAuth identifier
- `name`, `email` - User info
- `role` - 'user' or 'admin'
- `createdAt`, `updatedAt`, `lastSignedIn` - Timestamps

### Hackathons
- `id` - Primary key
- `title`, `description` - Hackathon details
- `prizePool`, `deadline`, `location` - Event info
- `mode` - 'online', 'in-person', or 'hybrid'
- `difficulty` - 'beginner', 'intermediate', or 'advanced'
- `url` - Original listing URL
- `source` - 'devpost', 'google-search', 'community', or 'manual'
- `tags` - JSON array of tags
- `approved` - Boolean for community submissions
- `createdAt`, `updatedAt` - Timestamps

### Submissions
- `id` - Primary key
- `userId` - Foreign key to users
- `url` - Submitted URL
- `title`, `description` - Extracted data
- `extractedData` - JSON with full extracted details
- `status` - 'pending', 'approved', or 'rejected'
- `rejectionReason` - Optional reason for rejection
- `createdAt`, `updatedAt` - Timestamps

### Favorites
- `id` - Primary key
- `userId` - Foreign key to users
- `hackathonId` - Foreign key to hackathons
- `createdAt` - Timestamp

## Data Ingestion

The backend includes a scheduled ingestion pipeline that runs:
1. **On boot** - Initial data load
2. **Every 6 hours** - Periodic refresh

The pipeline:
1. Fetches from Devpost public JSON API
2. Queries Google Custom Search API
3. Processes community submissions
4. Deduplicates by title + source
5. Classifies difficulty using AI
6. Upserts into database

## AI Judge Features

### Evaluation
The AI Judge provides:
- **Score** (0-10) based on feasibility, innovation, and impact
- **Strengths** (3-5 key points)
- **Weaknesses** (3-5 areas for improvement)
- **Suggestions** (3-5 actionable recommendations)

### Conversation
Users can have multi-turn conversations with the AI Judge, receiving feedback tailored to their skill level:
- **Beginner**: Encouraging, foundational guidance
- **Intermediate**: Balanced feedback with technical depth
- **Advanced**: Critical analysis and advanced suggestions

## Demo Mode

If `API_BASE` is empty or the backend is unreachable, the frontend automatically switches to demo mode:
- Rich sample hackathon data is bundled
- AI features show a friendly message
- Hero displays "Demo Mode" indicator
- Full UI remains functional

## Performance Optimizations

- **Lazy Loading**: Hackathon cards load on demand
- **Caching**: tRPC queries cached with 1-minute TTL
- **Code Splitting**: Route-based code splitting via Vite
- **Image Optimization**: Inline SVGs for animations, no external images
- **CSS-in-JS**: Tailwind for minimal bundle size

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- Mobile browsers (iOS Safari 14+, Chrome Mobile)

## Accessibility

- Keyboard navigation throughout
- ARIA labels on interactive elements
- Focus indicators on all buttons
- Color contrast meets WCAG AA standards
- Reduced motion support for animations

## Deployment

### Manus Hosting (Recommended)
```bash
# Create checkpoint
pnpm checkpoint

# Publish via Management UI
# Click "Publish" button in dashboard
```

### Custom Hosting
The app can be deployed to any Node.js hosting:

1. Build the project: `pnpm build`
2. Deploy the `dist/` directory
3. Set environment variables
4. Run `pnpm start`

### Docker
```dockerfile
FROM node:22-alpine
WORKDIR /app
COPY . .
RUN pnpm install
RUN pnpm build
EXPOSE 3000
CMD ["pnpm", "start"]
```

## Development

### Project Structure
```
beacon/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Page components
│   │   ├── lib/           # Utilities and tRPC client
│   │   ├── contexts/      # React contexts
│   │   └── App.tsx        # Main app component
│   └── index.html         # HTML entry point
├── server/                # Express backend
│   ├── services/          # Business logic
│   ├── db.ts              # Database helpers
│   ├── routers.ts         # tRPC procedures
│   └── _core/             # Framework plumbing
├── drizzle/               # Database schema and migrations
└── shared/                # Shared types and constants
```

### Code Style
- **Formatting**: Prettier (configured)
- **Linting**: TypeScript strict mode
- **Testing**: Vitest for unit tests
- **Commit**: Follow conventional commits

### Testing
```bash
# Run all tests
pnpm test

# Run specific test
pnpm test server/anthropic.test.ts

# Watch mode
pnpm test --watch
```

## Troubleshooting

### "Cannot apply unknown utility class `hover:beacon-glow`"
This error occurs if Tailwind component classes are used in className. Use inline styles instead:
```tsx
// ❌ Wrong
className="hover:beacon-glow"

// ✅ Right
onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 0 30px rgba(94, 234, 212, 0.6)')}
```

### Database connection errors
Ensure `DATABASE_URL` is set correctly and the database is accessible:
```bash
# Test connection
mysql -h $DB_HOST -u $DB_USER -p$DB_PASSWORD $DB_NAME -e "SELECT 1"
```

### AI Judge not responding
Check that `ANTHROPIC_API_KEY` is valid and has sufficient quota. The key should start with `sk-ant-` or `gsk_`.

## Contributing

1. Create a feature branch: `git checkout -b feature/amazing-feature`
2. Commit changes: `git commit -m 'Add amazing feature'`
3. Push to branch: `git push origin feature/amazing-feature`
4. Open a Pull Request

## License

MIT License - see LICENSE file for details

## Support

For issues, questions, or feedback:
- Open an issue on GitHub
- Check existing documentation
- Review the troubleshooting section

## Roadmap

- [ ] Mobile app (React Native)
- [ ] Hackathon calendar view
- [ ] Team formation matching
- [ ] Project showcase gallery
- [ ] Sponsor integration
- [ ] Notification system
- [ ] Advanced analytics dashboard
- [ ] Multi-language support

---

Built with ❤️ by the Beacon team. Discover your next hackathon opportunity.
