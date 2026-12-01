  function craftedWelcome() {
    const stages = [
      ['01','Define the fit','Turn your business description into an ideal customer profile.','profiles'],
      ['02','Find the people','Discover companies and contacts through Hunter.','research'],
      ['03','Build the context','Check lead fit and retrieve relevant product knowledge.','knowledge'],
      ['04','Make the introduction','Review the draft before the next outreach step.','outreach']
    ];
    return `<section class="cx-hero">
      <p class="cx-eyebrow cx-enter">A SALES WORKSPACE WITH AGENTS</p>
      <h1><span class="cx-mask"><span>BETTER LEADS.</span></span><span class="cx-mask"><span>REAL CONTEXT.</span></span></h1>
      <div class="cx-hero-bottom"><div class="cx-intro cx-enter"><p>From your business description to a considered introduction. Follow the research. Review the message. Decide the next move.</p>${button('Explore the workspace','overview',false,'arrow-up-right')}<span class="cx-preview-note">Interactive design preview · Fictional records</span></div>
      <div class="cx-paper cx-enter"><div class="cx-paper-top"><span class="cx-eyebrow">THE NEXT INTRODUCTION</span>${icon('arrow-up-right')}</div><p class="cx-paper-name">Sam Ali</p><p>Northstar Retail · Owner</p><div class="cx-paper-rule"></div><span class="cx-paper-label">BEFORE A MESSAGE GOES OUT</span><div class="cx-paper-line">Company evidence <span>Saved</span></div><div class="cx-paper-line">Product context <span>Retrieved</span></div><div class="cx-paper-line">Your review <span class="cx-review">Required</span></div><button class="cx-paper-link cursor-interaction" data-route="outreach">Read the introduction ${icon('arrow-right')}</button></div></div>
      <div class="cx-hero-caption"><span>Business → research → review</span><span>People stay in the loop ${icon('arrow-down')}</span></div>
    </section>
    <section class="cx-about"><p class="cx-eyebrow cx-enter">LESS GUESSWORK. MORE UNDERSTANDING.</p><div class="cx-ghost" aria-label="Know who. Know why."><span>KNOW WHO.</span><span>KNOW <em>WHY.</em></span><div class="cx-stamp"><span>YOUR BUSINESS.<br>YOUR CRITERIA.</span>${icon('scan-line')}<small>A profile before a prospect.</small></div></div><div class="cx-about-bottom"><p>Good outreach begins well before the first line. Give every agent the same business context, then keep the evidence beside the decision.</p>${button('See a customer profile','icp',false,'arrow-up-right')}</div></section>
    <section class="cx-process"><div class="cx-section-head cx-enter"><p class="cx-eyebrow">THE WORK, IN ORDER</p><h2>One introduction.<br>A considered process.</h2></div><div>${stages.map(([n,title,description,route])=>`<button class="cx-process-row cursor-interaction cx-enter" data-route="${route}"><span class="cx-index">${n}</span><span class="cx-row-title">${title}</span><span class="cx-row-description">${description}</span><span class="cx-circle">${icon('arrow-up-right')}</span></button>`).join('')}</div></section>
    <section class="cx-showcase"><div class="cx-showcase-copy cx-enter"><p class="cx-eyebrow">A WORKFLOW YOU CAN FOLLOW</p><h2>Let agents do the legwork.<br>Keep your judgement.</h2><p>Research, qualification and drafting move through a visible workflow. Review checkpoints keep important decisions with you.</p>${button('Follow a workflow','workflow',false,'arrow-up-right')}</div><div class="cx-work-window cx-enter"><div class="cx-window-bar"><span>SalesGenie / Workflow</span><span>Preview</span></div><div class="cx-window-content"><span class="cx-eyebrow">INDEPENDENT RETAIL OUTREACH</span><h3>Ready for your review.</h3>${[['Customer profile','Complete'],['Lead research','Complete'],['Fit assessment','Complete'],['Draft review','Waiting for you']].map(([label,status],i)=>`<div class="cx-work-step"><span>${i===3?'04':icon('check')}</span><p>${label}</p><small>${status}</small></div>`).join('')}<div class="cx-window-note">The introduction is a draft.<br>You decide what happens next.</div></div></div></section>
    <footer class="cx-footer"><div><p class="cx-eyebrow">START WITH YOUR BUSINESS</p><h2>A little context.<br>A better next move.</h2></div>${button('Create your workspace','register',false,'arrow-up-right')}<div class="cx-footer-bottom"><span>SalesGenie</span><div><button class="cursor-interaction" data-route="login">Sign in</button><button class="cursor-interaction" data-route="overview">Workspace preview ↗</button></div><small>Design preview · No messages are sent</small></div></footer>`;
  }
  function craftedMotion(app) {
    if (!app.querySelectorAll || typeof IntersectionObserver === 'undefined' || typeof matchMedia === 'undefined' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (app.craftedObserver) app.craftedObserver.disconnect();
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      if (el.animate) el.animate([{opacity:0,transform:'translateY(24px)'},{opacity:1,transform:'translateY(0)'}],{duration:850,easing:'cubic-bezier(.16,1,.3,1)',delay:Number(el.dataset.delay||0),fill:'backwards'});
      observer.unobserve(el);
    }),{threshold:.12});
    app.craftedObserver = observer;
    app.querySelectorAll('.cx-enter').forEach((el,index) => {el.dataset.delay=String((index%3)*90);observer.observe(el);});
    app.querySelectorAll('.cx-mask > span').forEach((el,index) => {
      if (el.animate) el.animate([{opacity:0,transform:'translateY(115%)'},{opacity:1,transform:'translateY(0)'}],{duration:1000,delay:index*140,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'});
    });
  }
