/**
 * SAV Helper AI – Admin JS
 *
 * Injecte le bouton "Assistant IA" dans la page de ticket SAV et gère
 * une modale 100 % autonome (aucune dépendance Bootstrap / PrestaShop CSS).
 *
 * Compatible PrestaShop 1.6 → 8 (jQuery disponible dans tous les admins PS).
 */
(function ($) {
    'use strict';

    /* ------------------------------------------------------------------ */
    /* Vérification que les données PHP sont disponibles                   */
    /* ------------------------------------------------------------------ */
    if (typeof window.savHelperAI === 'undefined') {
        return;
    }

    var ai = window.savHelperAI;

    /* ------------------------------------------------------------------ */
    /* IDs des éléments DOM                                                */
    /* ------------------------------------------------------------------ */
    var ID = {
        overlay:  'savai-modal',
        btn:      'savai-open-btn',
        prompt:   'savai-prompt-text',
        copyBtn:  'savai-copy-btn',
        closeBtn: 'savai-close-btn',
        closeX:   'savai-close-x',
        feedback: 'savai-copied-msg'
    };

    /* ------------------------------------------------------------------ */
    /* Démarrage                                                           */
    /* ------------------------------------------------------------------ */
    $(document).ready(function () {
        buildModal();
        injectButton();
        bindEvents();
    });

    /* ================================================================== */
    /* Construction de la modale                                           */
    /* ================================================================== */
    function buildModal() {
        if (document.getElementById(ID.overlay)) {
            return; // déjà présente
        }

        /*
         * Structure entièrement préfixée savai-.
         * Aucune classe Bootstrap utilisée — le CSS est fourni par
         * views/css/savhelperai.css et ne dépend pas du thème PS.
         */
        var wrapper = document.createElement('div');
        wrapper.innerHTML = [
            '<div id="' + ID.overlay + '" role="dialog" aria-modal="true" aria-labelledby="savai-title">',
            '  <div class="savai-dialog">',

            '    <div class="savai-header">',
            '      <h4 class="savai-title" id="savai-title">',
            '        \u2728 ' + esc(ai.labels.title) + esc(String(ai.threadId)),
            '      </h4>',
            '      <button type="button" id="' + ID.closeX + '" class="savai-close-x" aria-label="Fermer">',
            '        &times;',
            '      </button>',
            '    </div>',

            '    <div class="savai-body">',
            '      <p class="savai-subtitle">' + esc(ai.labels.subtitle) + '</p>',
            '      <textarea id="' + ID.prompt + '" class="savai-textarea" readonly></textarea>',
            '    </div>',

            '    <div class="savai-footer">',
            '      <span id="' + ID.feedback + '" class="savai-feedback">',
            '        \u2713 ' + esc(ai.labels.copied),
            '      </span>',
            '      <button type="button" id="' + ID.closeBtn + '" class="savai-btn savai-btn-close">',
            '        ' + esc(ai.labels.close),
            '      </button>',
            '      <button type="button" id="' + ID.copyBtn + '" class="savai-btn savai-btn-copy">',
            '        \u2398\u00a0' + esc(ai.labels.copy),
            '      </button>',
            '    </div>',

            '  </div>',
            '</div>'
        ].join('');

        document.body.appendChild(wrapper.firstElementChild);

        /*
         * Remplir la textarea via .value (pas innerHTML) pour éviter tout
         * problème d'encodage des caractères spéciaux du prompt.
         */
        document.getElementById(ID.prompt).value = ai.prompt;
    }

    /* ================================================================== */
    /* Injection du bouton dans la barre d'outils                         */
    /* ================================================================== */
    function injectButton() {
        if (document.getElementById(ID.btn)) {
            return;
        }

        /*
         * Le bouton n'a pas de classe Bootstrap — il est entièrement stylé
         * par #savai-open-btn dans savhelperai.css.
         */
        var $btn = $('<button/>', {
            type: 'button',
            id:   ID.btn,
            html: '\u2728\u00a0' + esc(ai.labels.btnText)
        });

        /*
         * Sélecteurs dans l'ordre de priorité :
         *   PS 1.6 → #toolbar-nav, .page-bar .bar-actions
         *   PS 1.7 → .page-header-toolbar .toolbar-actions
         *   PS 8   → .page-header-toolbar, .toolbar-body
         */
        var targets = [
            '#toolbar-nav',
            '.page-bar .bar-actions',
            '.page-header-toolbar .toolbar-actions',
            '.page-header-toolbar',
            '.page-bar',
            '#content .page-header',
            '.panel .panel-heading'
        ];

        var inserted = false;
        for (var i = 0; i < targets.length; i++) {
            var $t = $(targets[i]);
            if ($t.length) {
                $t.append($btn);
                inserted = true;
                break;
            }
        }

        if (!inserted) {
            /* Bouton flottant en dernier recours */
            $btn.css({
                position:     'fixed',
                bottom:       '30px',
                right:        '30px',
                zIndex:       99998,
                borderRadius: '30px',
                padding:      '10px 22px',
                boxShadow:    '0 4px 14px rgba(0,0,0,.4)'
            });
            $('body').append($btn);
        }
    }

    /* ================================================================== */
    /* Événements                                                          */
    /* ================================================================== */
    function bindEvents() {

        /* Ouvrir */
        $(document).on('click', '#' + ID.btn, function (e) {
            e.preventDefault();
            openModal();
        });

        /* Fermer — croix et bouton Fermer */
        $(document).on('click', '#' + ID.closeBtn + ', #' + ID.closeX, function () {
            closeModal();
        });

        /* Fermer — clic sur l'overlay (en dehors de la boîte) */
        $(document).on('click', '#' + ID.overlay, function (e) {
            if (e.target && e.target.id === ID.overlay) {
                closeModal();
            }
        });

        /* Copier */
        $(document).on('click', '#' + ID.copyBtn, function () {
            copyPrompt();
        });

        /* Touche Échap */
        $(document).on('keydown.savai', function (e) {
            var key = e.key || e.keyCode;
            if ((key === 'Escape' || key === 27) && isOpen()) {
                closeModal();
            }
        });
    }

    /* ================================================================== */
    /* Ouverture / fermeture — 100 % CSS, aucun appel Bootstrap           */
    /* ================================================================== */

    function openModal() {
        var el = document.getElementById(ID.overlay);
        if (!el) { return; }
        el.classList.add('savai-open');
        document.body.style.overflow = 'hidden';
        /* Focus sur la textarea pour faciliter la sélection clavier */
        var ta = document.getElementById(ID.prompt);
        if (ta) { setTimeout(function () { ta.focus(); }, 50); }
    }

    function closeModal() {
        var el = document.getElementById(ID.overlay);
        if (!el) { return; }
        el.classList.remove('savai-open');
        document.body.style.overflow = '';
    }

    function isOpen() {
        var el = document.getElementById(ID.overlay);
        return !!(el && el.classList.contains('savai-open'));
    }

    /* ------------------------------------------------------------------ */
    /* Copie dans le presse-papier                                         */
    /* ------------------------------------------------------------------ */

    /* ================================================================== */
    /* Copie dans le presse-papier                                        */
    /* ================================================================== */

    function copyPrompt() {
        var text = document.getElementById(ID.prompt).value;

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text)
                .then(showFeedback)
                .catch(legacyCopy);
        } else {
            legacyCopy();
        }
    }

    function legacyCopy() {
        try {
            var ta = document.getElementById(ID.prompt);
            ta.select();
            ta.setSelectionRange(0, ta.value.length); /* compatibilité mobile */
            document.execCommand('copy');
            showFeedback();
        } catch (e) { /* silencieux */ }
    }

    function showFeedback() {
        var $fb = $('#' + ID.feedback);
        $fb.stop(true, true).fadeIn(200);
        setTimeout(function () { $fb.fadeOut(600); }, 3500);
    }

    /* ================================================================== */
    /* Utilitaire — échappement HTML                                       */
    /* ================================================================== */
    function esc(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

}(typeof jQuery !== 'undefined' ? jQuery : $));
