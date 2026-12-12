# Beacon — Hackathon Aggregator TODO

## Backend Setup
- [x] Install dependencies: GSAP, Anthropic SDK, node-cron, cheerio, node-fetch
- [x] Create database schema for hackathons, submissions, favorites, admin logs
- [x] Set up environment variables for Anthropic API keys, Google Custom Search
- [x] Create data store module for file-based JSON storage
- [x] Implement Anthropic multi-key rotation client

## Backend API Endpoints
- [x] GET /api/hackathons - list with filters (source, mode, difficulty)
- [x] POST /api/submit - community submission with URL extraction
- [x] POST /api/judge - AI Judge scoring endpoint
- [x] POST /api/judge/chat - conversational AI Judge with streaming
- [x] POST /api/refresh - manual ingestion trigger
- [x] GET /api/health - health check
- [x] GET /api/favorites - get user's bookmarked hackathons
- [x] POST /api/favorites - add/remove favorite
- [x] GET /api/submissions - admin panel to view pending submissions
- [x] PATCH /api/submissions/:id - approve/reject submission

## Backend Services
- [x] Devpost ingestion service (public JSON endpoint)
- [x] Google Custom Search integration
- [x] Community submission URL extraction (Cheerio + node-fetch)
- [x] AI extraction and classification service
- [x] Scheduled ingestion pipeline (node-cron, 6-hour interval)
- [x] Deduplication logic by title + source

## Frontend - Design System & Setup
- [x] Install GSAP, @gsap/react, ScrollTrigger, Flip, CustomEase
- [x] Configure Tailwind CSS with blueprint aesthetic (white grid, cyan/pink accents)
- [x] Import fonts: Space Grotesk (headings), Inter (body), JetBrains Mono (metadata)
- [x] Create design tokens in index.css (colors, spacing, shadows)
- [x] Set up global styles with grid background and geometric patterns

## Frontend - Hero & Navigation
- [x] Build radar sweep animation (SVG + GSAP rotation)
- [x] Implement pulsing concentric rings animation
- [x] Create live ticker with infinite marquee (GSAP-driven)
- [x] Build top navigation with logo, search, auth state
- [x] Implement view switcher (Home ↔ AI Judge)

## Frontend - Hackathon Feed
- [x] Create 3D card component with tilt on mouse move
- [x] Build responsive grid layout
- [x] Implement card entrance stagger animation (Flip plugin)
- [x] Add hover effects: glow, scale, lift
- [x] Display card data: title, prize, deadline, tags, source badge

## Frontend - Filters & Search
- [x] Build filter chip components (magnetic hover, spring scale)
- [x] Implement theme filter
- [x] Implement prize range filter
- [x] Implement deadline filter
- [x] Implement mode filter (remote/in-person)
- [x] Implement skill level filter
- [x] Wire filters to API with loading states

## Frontend - Post a Hackathon Modal
- [ ] Create modal component with scale + blur backdrop entrance
- [ ] Build form with URL input field
- [ ] Implement URL validation
- [ ] Add loading state during submission
- [ ] Show success/error messages
- [ ] Wire to backend submission endpoint

## Frontend - AI Judge Page
- [x] Create full-page AI Judge layout
- [x] Build skill-level picker (Beginner/Intermediate/Advanced)
- [x] Implement chat interface with message history
- [x] Add message stagger animation (fade-up + bounce)
- [x] Parse AI response: score, strengths, weaknesses, suggestions
- [x] Display structured feedback with visual hierarchy
- [x] Implement streaming message support
- [x] Add "Back to Feed" navigation

## Frontend - User Authentication
- [x] Integrate Manus OAuth login
- [x] Display username in nav when logged in
- [x] Implement logout functionality
- [ ] Protect post-a-hackathon route
- [ ] Protect favorites route

## Frontend - Favorites/Bookmarks
- [x] Add heart icon to hackathon cards
- [x] Implement favorite toggle with optimistic update
- [ ] Create favorites page/view
- [x] Show favorited hackathons with visual indicator
- [x] Persist favorites to database

## Frontend - Admin Panel
- [ ] Create admin-only submissions review page
- [ ] Display pending community submissions
- [ ] Implement approve/reject buttons
- [ ] Show submission details: URL, extracted data, posted by, timestamp
- [ ] Add admin-only navigation link

## Frontend - Micro-interactions & Polish
- [x] Button magnetic hover + glow
- [ ] Loading skeletons with shimmer animation
- [ ] Empty states with motion
- [ ] Smooth scroll parallax with ScrollTrigger
- [x] Page transition animations (fade + scale + blur)
- [x] Hover card tilt with shadow/glow reaction
- [x] Filter chip animations
- [ ] Toast notifications for actions

## Frontend - Demo Mode
- [x] Create sample hackathon data
- [x] Implement API_BASE empty string detection
- [ ] Show "Demo Mode" indicator on hero
- [x] Graceful AI feature message when backend unavailable
- [x] Bundle sample data for offline experience

## Integration & Testing
- [x] Create vitest tests for backend services
- [ ] Test API endpoints with various filters
- [ ] Test AI Judge streaming response
- [ ] Test community submission workflow
- [ ] Test admin approval workflow
- [ ] Test favorites functionality
- [ ] Test authentication flows
- [ ] Test demo mode fallback

## Documentation
- [x] Write comprehensive README with setup instructions
- [x] Document environment variables (Anthropic keys, Google Custom Search)
- [x] Document API endpoint specs
- [x] Document data schema
- [x] Document multi-key rotation system
- [x] Add GSAP animation notes
- [x] Add deployment instructions

## Final Polish & Deployment
- [ ] Responsive design verification (mobile, tablet, desktop)
- [ ] Cross-browser testing
- [ ] Performance optimization (lazy loading, code splitting)
- [ ] SEO optimization (meta tags, structured data)
- [ ] Accessibility audit (keyboard nav, ARIA labels)
- [ ] Create checkpoint
- [ ] Deploy to production
