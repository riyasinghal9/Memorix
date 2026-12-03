import {
  Brain,
  Layers,
  Zap,
  BarChart3,
  Smartphone,
  Globe,
  Bookmark,
  Headphones,
  ShieldCheck,
  Apple,
  Play,
  ArrowRight,
  Check,
  Twitter,
  Instagram,
  Linkedin,
} from "lucide-react";

function App() {
  return (
    <>
      {/* ========== NAVBAR ========== */}
      <nav className="navbar">
        <div className="container">
          <a href="#" className="logo">
            Memorix
          </a>
          <ul className="nav-links">
            <li>
              <a href="#features">Features</a>
            </li>
            <li>
              <a href="#how-it-works">How It Works</a>
            </li>
            <li>
              <a href="#pricing">Pricing</a>
            </li>
            <li>
              <a href="#download">Download</a>
            </li>
          </ul>
          <a href="#download" className="nav-cta">
            Get the App
          </a>
        </div>
      </nav>

      {/* ========== HERO ========== */}
      <section className="hero">
        <div className="hero-content">
          <div className="hero-badge">
            <Zap size={14} /> Powered by Spaced Repetition Science
          </div>
          <h1>
            The Smartest Way
            <br />
            to <span className="gradient-text">Remember Everything</span>
          </h1>
          <p>
            Memorix uses the SM-5 spaced repetition algorithm to schedule your
            reviews at the perfect time. Browse thousands of expert-made decks or
            create your own — and never forget what you learn.
          </p>
          <div className="hero-buttons">
            <a href="#download" className="btn-primary">
              Download Free <ArrowRight size={18} />
            </a>
            <a href="#features" className="btn-secondary">
              See Features
            </a>
          </div>
          <div className="hero-stats">
            <div className="hero-stat">
              <h3>10K+</h3>
              <p>Active Learners</p>
            </div>
            <div className="hero-stat">
              <h3>500+</h3>
              <p>Public Decks</p>
            </div>
            <div className="hero-stat">
              <h3>2M+</h3>
              <p>Cards Reviewed</p>
            </div>
          </div>
        </div>
      </section>

      {/* ========== WHO WE ARE ========== */}
      <section className="section" id="about">
        <div className="container">
          <div className="section-header">
            <span className="section-label">Who We Are</span>
            <h2>
              Built by Learners,
              <br />
              for Learners
            </h2>
            <p>
              We're a passionate team of students and developers who believe
              effective studying shouldn't be complicated. Memorix was born
              from the frustration of forgetting what we studied — so we built
              the tool we wished we had.
            </p>
          </div>
        </div>
      </section>

      {/* ========== FEATURES ========== */}
      <section className="section" id="features">
        <div className="container">
          <div className="section-header">
            <span className="section-label">Features</span>
            <h2>Everything You Need to Learn Smarter</h2>
            <p>
              From intelligent scheduling to a thriving deck marketplace — we've
              got you covered.
            </p>
          </div>
          <div className="features-grid">
            <FeatureCard
              icon={<Brain size={26} />}
              title="SM-5 Spaced Repetition"
              description="Our algorithm adapts to your memory, scheduling reviews right before you'd forget. Study less, remember more."
            />
            <FeatureCard
              icon={<Layers size={26} />}
              title="Public Deck Marketplace"
              description="Browse and clone hundreds of expert-made decks across subjects — medical, language, programming, and more."
            />
            <FeatureCard
              icon={<Smartphone size={26} />}
              title="Swipe-Based Study"
              description="Grade cards with intuitive gestures — swipe left for Again, right for Good. Studying feels as natural as scrolling."
            />
            <FeatureCard
              icon={<BarChart3 size={26} />}
              title="Memory Health Analytics"
              description="Track your streaks, see volatile topics, and monitor retention with rich visual dashboards."
            />
            <FeatureCard
              icon={<Globe size={26} />}
              title="Offline-First Design"
              description="Study anywhere — even without internet. Your progress syncs seamlessly when you're back online."
            />
            <FeatureCard
              icon={<Headphones size={26} />}
              title="Audio & Image Cards"
              description="Attach images and audio to any card for richer, multi-sensory learning experiences."
            />
            <FeatureCard
              icon={<Bookmark size={26} />}
              title="Bookmarks & Favorites"
              description="Save challenging cards for quick reference. Swipe down during study to bookmark instantly."
            />
            <FeatureCard
              icon={<ShieldCheck size={26} />}
              title="Cloze Deletions"
              description="Create fill-in-the-blank cards that test active recall — the most effective way to solidify knowledge."
            />
            <FeatureCard
              icon={<Zap size={26} />}
              title="Smart Notifications"
              description="Get reminded when reviews are due so you never break your study streak."
            />
          </div>
        </div>
      </section>

      {/* ========== HOW IT WORKS ========== */}
      <section className="section how-it-works" id="how-it-works">
        <div className="container">
          <div className="section-header">
            <span className="section-label">How It Works</span>
            <h2>Start Learning in 3 Simple Steps</h2>
          </div>
          <div className="steps">
            <div className="step">
              <div className="step-number">1</div>
              <h3>Pick a Deck</h3>
              <p>
                Browse our growing catalog of public decks or create your own
                custom flashcard deck in seconds.
              </p>
            </div>
            <div className="step">
              <div className="step-number">2</div>
              <h3>Study Smart</h3>
              <p>
                Our SM-5 algorithm serves you the right cards at the right time.
                Just swipe to grade and keep going.
              </p>
            </div>
            <div className="step">
              <div className="step-number">3</div>
              <h3>Track & Grow</h3>
              <p>
                Watch your memory health improve over time with detailed
                analytics and streak tracking.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========== PRICING ========== */}
      <section className="section" id="pricing">
        <div className="container">
          <div className="section-header">
            <span className="section-label">Pricing</span>
            <h2>Plans That Grow with You</h2>
            <p>
              Start free and upgrade when you're ready. No hidden fees, cancel
              anytime.
            </p>
          </div>
          <div className="tiers-grid">
            <div className="tier-card">
              <div className="tier-name">Free</div>
              <div className="tier-price">
                $0 <span>/ forever</span>
              </div>
              <p className="tier-desc">Get started with the basics</p>
              <ul className="tier-features">
                <TierItem text="Browse free public decks" />
                <TierItem text="Create up to 3 decks" />
                <TierItem text="SM-5 spaced repetition" />
                <TierItem text="Basic streak tracking" />
              </ul>
              <button className="tier-btn outline">Get Started</button>
            </div>
            <div className="tier-card popular">
              <div className="tier-name">Starter</div>
              <div className="tier-price">
                $4.99 <span>/ mo</span>
              </div>
              <p className="tier-desc">Unlock more power</p>
              <ul className="tier-features">
                <TierItem text="Everything in Free" />
                <TierItem text="Unlimited deck creation" />
                <TierItem text="Audio & image cards" />
                <TierItem text="Priority new decks" />
                <TierItem text="Detailed analytics" />
              </ul>
              <button className="tier-btn primary">Start Free Trial</button>
            </div>
            <div className="tier-card">
              <div className="tier-name">Pro</div>
              <div className="tier-price">
                $9.99 <span>/ mo</span>
              </div>
              <p className="tier-desc">For serious learners</p>
              <ul className="tier-features">
                <TierItem text="Everything in Starter" />
                <TierItem text="Access all premium decks" />
                <TierItem text="Offline mode" />
                <TierItem text="Advanced memory insights" />
                <TierItem text="Early access to features" />
              </ul>
              <button className="tier-btn outline">Go Pro</button>
            </div>
          </div>
        </div>
      </section>

      {/* ========== DOWNLOAD ========== */}
      <section className="section download-section" id="download">
        <div className="container">
          <div className="download-box">
            <h2>
              Ready to Never Forget
              <br />
              What You Learn?
            </h2>
            <p>
              Download Memorix today and join thousands of learners mastering
              their subjects with science-backed spaced repetition.
            </p>
            <div className="store-buttons">
              <a
                href="https://apps.apple.com"
                target="_blank"
                rel="noopener noreferrer"
                className="store-btn"
              >
                <Apple size={28} />
                <span className="store-label">
                  <small>Download on the</small>
                  <strong>App Store</strong>
                </span>
              </a>
              <a
                href="https://play.google.com/store"
                target="_blank"
                rel="noopener noreferrer"
                className="store-btn"
              >
                <Play size={28} fill="#000" />
                <span className="store-label">
                  <small>Get it on</small>
                  <strong>Google Play</strong>
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ========== FOOTER ========== */}
      <footer className="footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <span className="logo">Memorix</span>
              <p>
                The smartest flashcard app built for modern learners. Powered by
                science, designed for you.
              </p>
            </div>
            <div className="footer-col">
              <h4>Product</h4>
              <ul>
                <li>
                  <a href="#features">Features</a>
                </li>
                <li>
                  <a href="#pricing">Pricing</a>
                </li>
                <li>
                  <a href="#download">Download</a>
                </li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Company</h4>
              <ul>
                <li>
                  <a href="#about">About</a>
                </li>
                <li>
                  <a href="#">Blog</a>
                </li>
                <li>
                  <a href="#">Careers</a>
                </li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Legal</h4>
              <ul>
                <li>
                  <a href="#">Privacy Policy</a>
                </li>
                <li>
                  <a href="#">Terms of Service</a>
                </li>
                <li>
                  <a href="#">Contact Us</a>
                </li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <p>&copy; {new Date().getFullYear()} Memorix. All rights reserved.</p>
            <div className="social-links">
              <a href="#" aria-label="Twitter">
                <Twitter size={20} />
              </a>
              <a href="#" aria-label="Instagram">
                <Instagram size={20} />
              </a>
              <a href="#" aria-label="LinkedIn">
                <Linkedin size={20} />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="feature-card">
      <div className="feature-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function TierItem({ text }: { text: string }) {
  return (
    <li>
      <span className="check">
        <Check size={16} />
      </span>
      {text}
    </li>
  );
}

export default App;
