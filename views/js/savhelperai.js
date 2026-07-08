/**
 * SAV Helper AI – Admin JS
 *
 * Injecte le bouton "Assistant IA" dans la page de ticket SAV,
 * construit et affiche la modale avec le prompt contextualisé.
 *
 * Compatible PrestaShop 1.6 → 8 (Bootstrap 3 / 4 / 5 + jQuery).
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
    var IDS = {
        modal:    'savai-modal',
        btn:      'savai-open-btn',
        prompt:   'savai-prompt-text',
        copyBtn:  'savai-copy-btn',
        closeBtn: 'savai-close-btn',
        closeX:   'savai-close-x',
        feedback: 'savai-copied-msg'
    };

    /* ------------------------------------------------------------------ */
    /* Initialisation après chargement du DOM                              */
    /* ------------------------------------------------------------------ */
    $(document).ready(function () {
        buildModal();
        injectButton();
        bindEvents();
    });

    /* ------------------------------------------------------------------ */
    /* Construction de la modale                                           */
    /* ------------------------------------------------------------------ */
    function buildModal() {
        if (document.getElementById(IDS.modal)) {
            return; // déjà présente
        }

        var wrapper = document.createElement('div');
        wrapper.innerHTML = [
            '<div id="' + IDS.modal + '" class="modal fade" tabindex="-1" role="dialog"',
            '     aria-labelledby="savai-modal-title" aria-hidden="true">',
            '  <div class="modal-dialog modal-lg" role="document">',
            '    <div class="modal-content">',

            '      <div class="modal-header">',
            '        <button type="button" id="' + IDS.closeX + '" class="close" aria-label="Fermer">',
            '          <span aria-hidden="true">&times;</span>',
            '        </button>',
            '        <h4 class="modal-title" id="savai-modal-title">',
            '          \u2728 ' + esc(ai.labels.title) + esc(String(ai.threadId)),
            '        </h4>',
            '      </div>',

            '      <div class="modal-body">',
            '        <p class="text-muted" style="margin-bottom:8px;font-size:13px;">',
            '          ' + esc(ai.labels.subtitle),
            '        </p>',
            '        <textarea',
            '          id="' + IDS.prompt + '"',
            '          class="form-control"',
            '          rows="22"',
            '          readonly',
            '          style="font-size:12px;font-family:\'Courier New\',Courier,monospace;',
            '                 white-space:pre;resize:vertical;line-height:1.45;"',
            '        ></textarea>',
            '      </div>',

            '      <div class="modal-footer">',
            '        <span id="' + IDS.feedback + '"',
            '              style="display:none;color:#3c763d;margin-right:10px;font-weight:bold;">',
            '          \u2713 ' + esc(ai.labels.copied),
            '        </span>',
            '        <button type="button" class="btn btn-default" id="' + IDS.closeBtn + '">',
            '          ' + esc(ai.labels.close),
            '        </button>',
            '        <button type="button" class="btn btn-success" id="' + IDS.copyBtn + '">',
            '          \u2398 ' + esc(ai.labels.copy),
            '        </button>',
            '      </div>',

            '    </div>',
            '  </div>',
            '</div>'
        ].join('\n');

        document.body.appendChild(wrapper.firstElementChild);

        /*
         * On remplit la textarea via .value (et non innerHTML) pour éviter
         * tout problème d'encodage des caractères spéciaux du prompt.
         */
        document.getElementById(IDS.prompt).value = ai.prompt;
    }

    /* ------------------------------------------------------------------ */
    /* Injection du bouton dans la barre d'outils                         */
    /* ------------------------------------------------------------------ */
    function injectButton() {
        if (document.getElementById(IDS.btn)) {
            return;
        }

        var $btn = $('<button/>', {
            type:  'button',
            id:    IDS.btn,
            'class': 'btn btn-default',
            html:  '\u2728 ' + esc(ai.labels.btnText)
        }).css({ marginLeft: '5px', cursor: 'pointer' });

        /*
         * Sélecteurs testés dans l'ordre de priorité :
         *   PS 1.6  → #toolbar-nav, .page-bar .bar-actions
         *   PS 1.7  → .page-header-toolbar .toolbar-actions
         *   PS 8    → .page-header-toolbar, .toolbar-body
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
            $btn.addClass('btn-info').css({
                position:     'fixed',
                bottom:       '30px',
                right:        '30px',
                zIndex:       9990,
                borderRadius: '30px',
                padding:      '10px 20px',
                boxShadow:    '0 4px 14px rgba(0,0,0,.4)'
            });
            $('body').append($btn);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Liaisons d'événements                                               */
    /* ------------------------------------------------------------------ */
    function bindEvents() {

        /* Ouvrir la modale */
        $(document).on('click', '#' + IDS.btn, function (e) {
            e.preventDefault();
            openModal();
        });

        /* Fermer via la croix ou le bouton Fermer */
        $(document).on('click', '#' + IDS.closeBtn + ', #' + IDS.closeX, function () {
            closeModal();
        });

        /* Fermer sur clic sur le backdrop */
        $(document).on('click', '#' + IDS.modal, function (e) {
            if (e.target && e.target.id === IDS.modal) {
                closeModal();
            }
        });

        /* Copier */
        $(document).on('click', '#' + IDS.copyBtn, function () {
            copyPrompt();
        });

        /* Touche Échap */
        $(document).on('keydown.savai', function (e) {
            var key = e.key || e.keyCode;
            if ((key === 'Escape' || key === 27) && isModalVisible()) {
                closeModal();
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /* Gestion de la modale (Bootstrap 3 / 4 / 5 + fallback manuel)       */
    /* ------------------------------------------------------------------ */

    function openModal() {
        var $modal = $('#' + IDS.modal);

        if ($.fn.modal) {
            /* Bootstrap 3 ou 4 */
            $modal.modal({ backdrop: true, keyboard: true });
            $modal.modal('show');
        } else if (window.bootstrap && window.bootstrap.Modal) {
            /* Bootstrap 5 */
            new window.bootstrap.Modal($modal[0], { backdrop: true, keyboard: true }).show();
        } else {
            manualShow($modal);
        }
    }

    function closeModal() {
        var $modal = $('#' + IDS.modal);

        if ($.fn.modal) {
            $modal.modal('hide');
        } else if (window.bootstrap && window.bootstrap.Modal) {
            var inst = window.bootstrap.Modal.getInstance($modal[0]);
            if (inst) { inst.hide(); }
        } else {
            manualHide($modal);
        }
    }

    function isModalVisible() {
        var el = document.getElementById(IDS.modal);
        return !!(el && el.offsetParent !== null);
    }

    function manualShow($modal) {
        if (!$('.savai-bd').length) {
            $('<div/>', { 'class': 'modal-backdrop savai-bd fade in show' }).appendTo('body');
        }
        $modal.css('display', 'block').addClass('in show');
        $('body').addClass('modal-open');
    }

    function manualHide($modal) {
        $modal.css('display', 'none').removeClass('in show');
        $('.savai-bd').remove();
        $('body').removeClass('modal-open');
    }

    /* ------------------------------------------------------------------ */
    /* Copie dans le presse-papier                                         */
    /* ------------------------------------------------------------------ */

    function copyPrompt() {
        var text = document.getElementById(IDS.prompt).value;

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text)
                .then(showFeedback)
                .catch(function () { legacyCopy(); });
        } else {
            legacyCopy();
        }
    }

    function legacyCopy() {
        try {
            var ta = document.getElementById(IDS.prompt);
            ta.select();
            ta.setSelectionRange(0, ta.value.length); /* compatibilité mobile */
            document.execCommand('copy');
            showFeedback();
        } catch (e) { /* silencieux */ }
    }

    function showFeedback() {
        var $fb = $('#' + IDS.feedback);
        $fb.stop(true, true).fadeIn(200);
        setTimeout(function () { $fb.fadeOut(600); }, 3500);
    }

    /* ------------------------------------------------------------------ */
    /* Utilitaire : échappement HTML basique                               */
    /* ------------------------------------------------------------------ */
    function esc(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

}(typeof jQuery !== 'undefined' ? jQuery : $));
