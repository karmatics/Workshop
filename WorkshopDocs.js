/**
 * WorkshopDocs
 * Launches the DocumentReader documentation system as a non-intrusive overlay
 * inside the 3D Workshop app, wired to Luno's Living Directives, Revisions,
 * Comments Hub, Aardvark, and Markdown Export tools.
 */
class WorkshopDocs {
  static _instance = null;

  constructor(workshopApp = null) {
    this.workshop = workshopApp;
    this.overlay = null;
    this.reader = null;
    this.isOpen = false;
    this._prevDocOverflow = '';
    this._prevBodyOverflow = '';
  }

  static getPages() {
      return [
        { id: 'overview', title: '1. Workshop Overview', docClass: () => globalThis.WorkshopOverviewDoc },
        { id: 'pleasure-pain', title: '2. Pleasure & Pain Machine', docClass: () => globalThis.WorkshopPpmDoc },
        { id: 'human-midi', title: '3. Smart Human & MIDI', docClass: () => globalThis.WorkshopHumanMidiDoc },
        { id: 'manipulation-grouping', title: '4. Grouping & AccuDraw', docClass: () => globalThis.WorkshopPropsAccuDrawDoc },
        { id: 'modular-plan', title: '5. Modularization Plan & Progress', docClass: () => globalThis.WorkshopModularPlanDoc }
      ];
    }
  static async toggle(workshopApp = null) {
    if (!this._instance) {
      this._instance = new WorkshopDocs(workshopApp);
    } else if (workshopApp) {
      this._instance.workshop = workshopApp;
    }
    if (this._instance.isOpen) {
      this._instance.close();
      return false;
    }
    await this._instance.open();
    return true;
  }

  async open(initialPageId = null) {
        if (this.isOpen && this.overlay) {
          if (initialPageId && this.reader) this.reader.switchPage(initialPageId);
          return this;
        }

        if (typeof DocumentReader === 'undefined') {
          alert('DocumentReader library module is not loaded yet.');
          return null;
        }

        if (typeof globalThis.WorkshopModularPlanDoc === 'undefined') {
          try {
            const planUrl = this.workshop?._resolveCrossAppUrl
              ? this.workshop._resolveCrossAppUrl('Workshop/WorkshopModularPlanDoc.js')
              : 'WorkshopModularPlanDoc.js';
            await new Promise((resolve) => {
              const s = document.createElement('script');
              s.src = planUrl;
              s.onload = () => resolve();
              s.onerror = () => resolve();
              document.head.appendChild(s);
            });
          } catch (e) {}
        }

        if (!document.querySelector('template[data-workshop-docs]')) {
          try {
            const docsUrl = this.workshop?._resolveCrossAppUrl
              ? this.workshop._resolveCrossAppUrl('Workshop/content/workshop-docs.html')
              : 'content/workshop-docs.html';
            const res = await fetch(docsUrl);
            if (res.ok) {
              const html = await res.text();
              const tmp = document.createElement('div');
              tmp.innerHTML = html;
              tmp.querySelectorAll('[data-page]').forEach((pageEl) => {
                const pId = pageEl.getAttribute('data-page');
                const tpl = document.createElement('template');
                tpl.setAttribute('data-page', pId);
                tpl.setAttribute('data-workshop-docs', 'true');
                tpl.innerHTML = pageEl.innerHTML;
                document.body.appendChild(tpl);
              });
            }
          } catch (e) {}
        }

        this._prevDocOverflow = document.documentElement.style.overflow;
        this._prevDocOverflowY = document.documentElement.style.overflowY;
        this._prevDocHeight = document.documentElement.style.height;
        this._prevBodyOverflow = document.body.style.overflow;
        this._prevBodyOverflowY = document.body.style.overflowY;
        this._prevBodyHeight = document.body.style.height;

        this.overlay = document.createElement('div');
        this.overlay.id = 'workshop-docs-overlay';
        Object.assign(this.overlay.style, {
          position: 'fixed',
          inset: '0',
          zIndex: '95000',
          background: '#090d16',
          overflowY: 'auto',
          overflowX: 'hidden'
        });

        const mountHost = document.createElement('div');
        mountHost.id = 'workshop-docs-mount';
        this.overlay.appendChild(mountHost);
        document.body.appendChild(this.overlay);

        const closeBtn = document.createElement('button');
        closeBtn.id = 'workshop-docs-close-btn';
        closeBtn.textContent = '✕ Return to 3D Workshop';
        Object.assign(closeBtn.style, {
          position: 'fixed',
          bottom: '22px',
          right: '22px',
          zIndex: '96000',
          padding: '9px 16px',
          borderRadius: '22px',
          border: '1.5px solid #00f2fe',
          background: 'rgba(9, 13, 22, 0.94)',
          color: '#00f2fe',
          fontFamily: 'monospace',
          fontSize: '12px',
          fontWeight: '800',
          cursor: 'pointer',
          boxShadow: '0 8px 28px rgba(0, 0, 0, 0.75), 0 0 18px rgba(0, 242, 254, 0.35)'
        });
        closeBtn.onclick = () => this.close();
        this.overlay.appendChild(closeBtn);

        this.reader = new DocumentReader({
          container: mountHost,
          dossierId: 'Workshop',
          brandTitle: 'Workshop Docs',
          brandIcon: '🔧',
          pages: WorkshopDocs.getPages(),
          disableEmptyHashFallback: true,
          itemNotesClass: globalThis.CadPlanItemNotes || globalThis.DocumentItemNotes,
          editorClass: globalThis.CadPlanDocumentEditor || globalThis.DocumentEditor
        });

        await this.reader.init();
        if (initialPageId) {
          this.reader.switchPage(initialPageId, false);
        }

        if (this.reader.navBar) this.reader.navBar.style.zIndex = '95500';
        if (this.reader.progressTrack) this.reader.progressTrack.style.zIndex = '95499';

        this._overlayScrollHandler = () => {
          if (!this.overlay || !this.reader?.progressBar) return;
          const max = this.overlay.scrollHeight - this.overlay.clientHeight;
          if (max > 0) {
            this.reader.progressBar.style.width = `${Math.min(100, Math.max(0, (this.overlay.scrollTop / max) * 100))}%`;
          }
        };
        this.overlay.addEventListener('scroll', this._overlayScrollHandler, { passive: true });

        this._escHandler = (e) => {
          if (e.key === 'Escape' && !document.querySelector('.uw-dialog')) {
            this.close();
          }
        };
        window.addEventListener('keydown', this._escHandler);

        this.isOpen = true;
        return this;
      }
  close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      if (this._escHandler) {
        window.removeEventListener('keydown', this._escHandler);
        this._escHandler = null;
      }
      if (this._overlayScrollHandler && this.overlay) {
        this.overlay.removeEventListener('scroll', this._overlayScrollHandler);
        this._overlayScrollHandler = null;
      }
      if (this.reader) {
        try { this.reader.destroy(); } catch (e) {}
        this.reader = null;
      }
      if (this.overlay) {
        this.overlay.remove();
        this.overlay = null;
      }
      document.documentElement.style.overflow = this._prevDocOverflow || '';
      document.documentElement.style.overflowY = this._prevDocOverflowY || '';
      document.documentElement.style.height = this._prevDocHeight || '';
      document.body.style.overflow = this._prevBodyOverflow || '';
      document.body.style.overflowY = this._prevBodyOverflowY || '';
      document.body.style.height = this._prevBodyHeight || '';
    }
}

globalThis.WorkshopDocs = WorkshopDocs;
if (typeof window !== 'undefined') window.WorkshopDocs = WorkshopDocs;
if (typeof module !== 'undefined' && module.exports) module.exports = WorkshopDocs;