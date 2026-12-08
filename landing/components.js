// Shared Header, Navigation, and Footer Renderer (Zero-Build Static Landing)
(function renderSharedLayout() {
    const body = document.body;
    const page = (body && body.dataset && body.dataset.page) || 'index';
    const isHome = page === 'index';
    const homePrefix = isHome ? '' : 'index.html';

    const navClass = (active) => active
        ? 'text-cyan-600 dark:text-cyan-400 font-semibold'
        : 'hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors';

    const mobileNavClass = (active) => active
        ? 'block py-2 text-cyan-600 dark:text-cyan-400 font-semibold'
        : 'block py-2 text-slate-700 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 font-medium';

    const docsHref = isHome ? '#docs' : 'index.html#docs';
    const docsClick = isHome ? ' onclick="openDocsModal()"' : '';
    const ctaMarkup = isHome
        ? `<button onclick="openModal()"
                   class="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 dark:from-cyan-500 dark:to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold text-sm shadow-md shadow-cyan-500/20 hover:shadow-cyan-500/30 transition-all transform hover:-translate-y-0.5">
                    Get Started
                </button>`
        : `<a href="index.html"
                   class="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 dark:from-cyan-500 dark:to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold text-sm shadow-md shadow-cyan-500/20 transition-all">
                    Back to Overview
                </a>`;

    const mobileCtaMarkup = isHome
        ? `<button onclick="openModal()" class="w-full py-2.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold text-sm">
                    Get Started
                </button>`
        : `<a href="index.html" class="w-full text-center py-2.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold text-sm">
                    Back to Overview
                </a>`;

    const headerMount = document.getElementById('ag-shared-header');
    if (headerMount) {
        headerMount.innerHTML = `
    <header class="fixed top-0 left-0 right-0 z-50 adaptive-nav border-b border-slate-200 dark:border-white/5 shadow-sm">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
            <a href="${isHome ? '#' : 'index.html'}" class="flex items-center gap-3 group">
                <div class="w-10 h-10 group-hover:scale-105 transition-transform">
                    <img src="ag_logo.png" alt="Architecture Guard Logo" class="w-full h-full object-contain filter drop-shadow-[0_0_10px_rgba(2,132,199,0.3)] dark:drop-shadow-[0_0_10px_rgba(0,229,255,0.4)]">
                </div>
                <div class="flex flex-col">
                    <span class="font-bold text-lg tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                        Architecture <span class="text-cyan-600 dark:text-cyan-400">Guard</span>
                    </span>
                    <span class="text-[10px] text-cyan-700 dark:text-cyan-400 font-mono tracking-wider uppercase -mt-1 font-semibold">v3.13.0 Governance</span>
                </div>
            </a>

            <nav class="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300" aria-label="Primary Navigation">
                <a href="${homePrefix}#overview" class="${navClass(false)}">Overview</a>
                <a href="agent-loops.html" class="${navClass(page === 'agent-loops')}"${page === 'agent-loops' ? ' aria-current="page"' : ''}>Agent Loops</a>
                <a href="engineering-intelligence.html" class="${navClass(page === 'engineering-intelligence')}"${page === 'engineering-intelligence' ? ' aria-current="page"' : ''}>Intelligence</a>
                <a href="governance-delivery.html" class="${navClass(page === 'governance-delivery')}"${page === 'governance-delivery' ? ' aria-current="page"' : ''}>Governance</a>
                <a href="engineering-assurance.html" class="${navClass(page === 'engineering-assurance')}"${page === 'engineering-assurance' ? ' aria-current="page"' : ''}>Assurance</a>
                <a href="ecosystem.html" class="${navClass(page === 'ecosystem')}"${page === 'ecosystem' ? ' aria-current="page"' : ''}>Ecosystem</a>
                <a href="${docsHref}"${docsClick} class="${navClass(false)}">Docs</a>
            </nav>

            <div class="hidden md:flex items-center gap-3">
                <button id="theme-toggle-btn"
                        class="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-amber-400 hover:border-slate-400 dark:hover:border-slate-700 transition-all shadow-sm"
                        aria-label="Toggle Theme" title="Toggle Light/Dark Theme">
                    <i id="theme-toggle-icon" class="fa-solid fa-moon text-base"></i>
                </button>

                <a href="https://github.com/DyanGalih/architecture-guard" target="_blank" rel="noopener noreferrer"
                   id="github-star-btn"
                   class="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-800 transition-all hover:border-slate-400 dark:hover:border-slate-600 shadow-sm">
                    <i class="fa-brands fa-github text-base"></i>
                    <span>Star</span>
                    <span class="bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-[11px] text-cyan-600 dark:text-cyan-400 font-mono border border-slate-200 dark:border-slate-700" id="star-count">...</span>
                </a>

                ${ctaMarkup}
            </div>

            <div class="flex items-center gap-2 lg:hidden">
                <button id="theme-toggle-btn-mobile"
                        class="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-amber-400 text-sm"
                        aria-label="Toggle Theme">
                    <i id="theme-toggle-icon-mobile" class="fa-solid fa-moon"></i>
                </button>
                <button id="mobile-menu-btn" class="text-slate-700 dark:text-slate-300 hover:text-black dark:hover:text-white p-2" aria-label="Toggle Menu">
                    <i class="fa-solid fa-bars text-xl"></i>
                </button>
            </div>
        </div>

        <div id="mobile-menu" class="hidden lg:hidden glass-card border-t border-slate-200 dark:border-white/10 px-4 pt-3 pb-6 space-y-3">
            <a href="${homePrefix}#overview" class="${mobileNavClass(false)}">Overview</a>
            <a href="agent-loops.html" class="${mobileNavClass(page === 'agent-loops')}"${page === 'agent-loops' ? ' aria-current="page"' : ''}>Agent Loops</a>
            <a href="engineering-intelligence.html" class="${mobileNavClass(page === 'engineering-intelligence')}"${page === 'engineering-intelligence' ? ' aria-current="page"' : ''}>Intelligence</a>
            <a href="governance-delivery.html" class="${mobileNavClass(page === 'governance-delivery')}"${page === 'governance-delivery' ? ' aria-current="page"' : ''}>Governance &amp; Delivery</a>
            <a href="engineering-assurance.html" class="${mobileNavClass(page === 'engineering-assurance')}"${page === 'engineering-assurance' ? ' aria-current="page"' : ''}>Assurance &amp; PRs</a>
            <a href="ecosystem.html" class="${mobileNavClass(page === 'ecosystem')}"${page === 'ecosystem' ? ' aria-current="page"' : ''}>Ecosystem</a>
            <a href="${docsHref}"${docsClick} class="${mobileNavClass(false)}">Documentation</a>

            <div class="pt-4 flex flex-col gap-3">
                <a href="https://github.com/DyanGalih/architecture-guard" target="_blank" rel="noopener noreferrer" class="flex items-center justify-center gap-2 py-2.5 rounded-lg glass-card text-sm font-semibold">
                    <i class="fa-brands fa-github"></i> Star on GitHub (<span id="star-count-mobile">...</span>)
                </a>
                ${mobileCtaMarkup}
            </div>
        </div>
    </header>`;
    }

    const footerMount = document.getElementById('ag-shared-footer');
    if (footerMount) {
        footerMount.innerHTML = `
    <footer id="community" class="py-12 border-t border-slate-200 dark:border-white/5 bg-slate-100 dark:bg-navy-950 text-xs text-slate-600 dark:text-slate-400">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div class="flex items-center gap-3">
                <i class="fa-solid fa-shield-halved text-cyan-600 dark:text-cyan-400 text-base"></i>
                <span>Architecture Guard v3.13.0 under the <a href="https://opensource.org/licenses/MIT" target="_blank" rel="noopener" class="text-slate-900 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 underline underline-offset-2">MIT License</a> · Built for <a href="https://github.com/Fission-AI/OpenSpec" target="_blank" rel="noopener noreferrer" class="text-slate-900 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 underline underline-offset-2">OpenSpec</a> &amp; <a href="https://github.com/github/spec-kit" target="_blank" rel="noopener noreferrer" class="text-slate-900 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 underline underline-offset-2">Spec Kit</a> · Inspired by <a href="https://github.com/DietrichGebert/ponytail" target="_blank" rel="noopener noreferrer" class="text-slate-900 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 underline underline-offset-2">Ponytail</a></span>
            </div>

            <div class="flex items-center gap-6 font-medium">
                <a href="https://github.com/DyanGalih/architecture-guard" target="_blank" rel="noopener noreferrer" class="hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors">GitHub</a>
                <a href="${homePrefix}#flagship" class="${navClass(false)}">Flagship</a>
                <a href="${homePrefix}#pipeline" class="${navClass(false)}">Pipeline</a>
                <a href="agent-loops.html" class="${navClass(page === 'agent-loops')}">Agent Loops</a>
                <a href="${homePrefix}#ecosystem" class="${navClass(false)}">Agents</a>
                <a href="${homePrefix}#credits" class="${navClass(false)}">Credits</a>
                <a href="${docsHref}"${docsClick} class="${navClass(false)}">Docs</a>
            </div>
        </div>
    </footer>`;
    }
})();
