import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, Braces, Layers3, ScanLine } from 'lucide-react'
import PageTransition from '../components/ui/PageTransition'

function StudioPreview() {
  return (
    <div className="studio-scene" aria-label="Illustration of a Figma design being translated into React code">
      <div className="scene-glow" aria-hidden="true" />
      <div className="scene-orbit scene-orbit-one" aria-hidden="true" />
      <div className="scene-orbit scene-orbit-two" aria-hidden="true" />
      <div className="scene-float scene-float-top" aria-hidden="true"><span className="scene-float-dot" /> SOURCE FRAME <b>04</b></div>
      <div className="studio-preview">
      <div className="preview-topbar">
        <span className="preview-mark">D<span>.</span></span>
        <span className="preview-file">Untitled / checkout flow</span>
        <span className="preview-state"><i /> Design preview</span>
      </div>
      <div className="preview-body">
        <div className="preview-rail"><span>⌂</span><span>▦</span><span>◌</span></div>
        <div className="preview-canvas">
          <div className="canvas-label">FRAME 04 <span>·</span> CHECKOUT</div>
          <div className="checkout-art">
            <div className="checkout-brand">FIELDNOTES</div>
            <div className="checkout-title">Made for the<br /><em>long way home.</em></div>
            <div className="checkout-product"><div className="product-sun" /><div className="product-bag"><span /></div></div>
            <div className="checkout-foot"><span>Trail Pack / 28L</span><b>$148 <i>↗</i></b></div>
          </div>
        </div>
        <div className="preview-code">
          <div className="code-heading"><span>Generated component</span><span>TSX</span></div>
          <div className="code-lines" aria-hidden="true">
            <p><i>01</i><span className="c-purple">export default</span> <span className="c-blue">function</span> Checkout() {'{'}</p>
            <p><i>02</i>  <span className="c-purple">return</span> (</p>
            <p><i>03</i>    &lt;<span className="c-blue">main</span> className=<span className="c-green">"checkout"</span>&gt;</p>
            <p><i>04</i>      &lt;<span className="c-blue">ProductCard</span> /&gt;</p>
            <p><i>05</i>      &lt;<span className="c-blue">OrderSummary</span> /&gt;</p>
            <p><i>06</i>    &lt;/<span className="c-blue">main</span>&gt;</p>
            <p><i>07</i>  )</p>
            <p><i>08</i>{'}'}</p>
          </div>
          <div className="code-note"><Braces size={14} /> Structure, styles, and assets in one pass</div>
        </div>
      </div>
      </div>
      <div className="scene-float scene-float-bottom" aria-hidden="true"><span>↗</span> CODE VIEW <b>React / TSX</b></div>
    </div>
  )
}

export default function LandingPage() {
  return (
    <PageTransition>
      <div className="landing-shell">
        <section className="landing-hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-rule" /> THE DESIGN HANDOFF, REIMAGINED</div>
            <h1>From canvas<br />to <em>component.</em></h1>
            <p>Bring a Figma file into your workspace. Explore its structure, choose a frame, and shape the first pass of code around the design.</p>
            <div className="hero-actions">
              <Link to="/signup" className="action-primary">Open your studio <ArrowRight size={16} /></Link>
              <a href="#how-it-works" className="action-secondary">See how it works <ArrowDown size={15} /></a>
            </div>
            <div className="hero-footnote"><span className="mini-swatch" /> Your file stays in your workflow. Connect Figma when you’re ready.</div>
          </div>
          <StudioPreview />
          <div className="hero-index"><span>01</span><span className="index-line" /><span>DESIGN TO DEVELOPMENT</span></div>
        </section>

        <section className="principles" id="features">
          <div className="section-intro"><span className="eyebrow">A BETTER HANDOFF</span><h2>Keep the design intent.<br /><em>Lose the busywork.</em></h2></div>
          <div className="principle-list">
            <article><span className="principle-icon"><ScanLine size={20} /></span><div><h3>Read the whole file</h3><p>Inspect frames, components, images, colors, and type styles from a Figma file in one place.</p></div><span className="principle-no">01</span></article>
            <article><span className="principle-icon"><Layers3 size={20} /></span><div><h3>Keep your project organized</h3><p>Save imports alongside your work, then return to the frame details when you need them.</p></div><span className="principle-no">02</span></article>
            <article><span className="principle-icon"><Braces size={20} /></span><div><h3>Start from usable React</h3><p>Generate a component foundation from selected designs and refine it in your own codebase.</p></div><span className="principle-no">03</span></article>
          </div>
        </section>

        <section className="workflow" id="how-it-works">
          <div className="workflow-heading"><span className="eyebrow">FROM FILE TO FIRST COMMIT</span><h2>A handoff with<br /><em>fewer loose ends.</em></h2></div>
          <div className="workflow-steps">
            <div><span>01 / CONNECT</span><h3>Bring a Figma file</h3><p>Connect with your personal access token, then paste a file URL or key.</p></div>
            <div><span>02 / INSPECT</span><h3>Find the pieces</h3><p>Browse the frames, reusable components, images, and design tokens you need.</p></div>
            <div><span>03 / GENERATE</span><h3>Make it yours</h3><p>Generate React code, review it, and adapt the result to your application.</p></div>
          </div>
          <Link to="/signup" className="workflow-link">Start with a Figma file <ArrowRight size={16} /></Link>
        </section>

        <section className="preview-strip" id="preview"><span>BUILT FOR THE WORK BETWEEN DESIGN AND CODE</span><p>One workspace for the details that usually get lost in the handoff.</p><Link to="/docs">Read the documentation <ArrowRight size={15} /></Link></section>
      </div>
    </PageTransition>
  )
}
