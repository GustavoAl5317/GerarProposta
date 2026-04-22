/**
 * Popup - Componente de janela flutuante / modal
 * Uso: Popup.show({ title, content, onClose })
 *      Popup.confirm({ title, message, onConfirm, onCancel })
 */
(function () {
  'use strict';

  const overlayClass = 'popup-overlay';
  const cardClass = 'popup-card';

  function createOverlay() {
    let el = document.querySelector('.' + overlayClass);
    if (!el) {
      el = document.createElement('div');
      el.className = overlayClass;
      el.style.display = 'none';
      document.body.appendChild(el);
    }
    return el;
  }

  window.Popup = {
    /**
     * Exibe um popup
     * @param {Object} opts
     * @param {string} [opts.title] - Título
     * @param {string|HTMLElement} opts.content - Conteúdo (HTML string ou elemento)
     * @param {Function} [opts.onClose] - Callback ao fechar
     * @param {boolean} [opts.closeOnBackdrop] - Fechar ao clicar fora (default: true)
     * @param {string} [opts.width] - Largura (ex: '400px', '90%')
     */
    show: function (opts) {
      const overlay = createOverlay();
      overlay.innerHTML = '';

      const card = document.createElement('div');
      card.className = cardClass;

      if (opts.title) {
        const header = document.createElement('div');
        header.className = 'popup-header';
        header.innerHTML = '<strong>' + (opts.title || '') + '</strong>' +
          '<button type="button" class="popup-close" aria-label="Fechar">✕</button>';
        card.appendChild(header);
      }

      const body = document.createElement('div');
      body.className = 'popup-body';
      if (typeof opts.content === 'string') {
        body.innerHTML = opts.content;
      } else if (opts.content && opts.content.nodeType) {
        body.appendChild(opts.content);
      }
      card.appendChild(body);

      if (opts.width) {
        card.style.width = opts.width;
      }

      overlay.appendChild(card);
      overlay.style.display = 'flex';

      function close() {
        overlay.style.display = 'none';
        overlay.classList.remove('popup-visible');
        if (typeof opts.onClose === 'function') {
          opts.onClose();
        }
      }

      overlay.querySelector('.popup-close')?.addEventListener('click', close);

      if (opts.closeOnBackdrop !== false) {
        overlay.addEventListener('click', function (e) {
          if (e.target === overlay) close();
        });
      }

      card.addEventListener('click', function (e) {
        e.stopPropagation();
      });

      overlay.classList.add('popup-visible');
      return { close: close };
    },

    /**
     * Popup de confirmação
     * @param {Object} opts
     * @param {string} opts.title - Título
     * @param {string} opts.message - Mensagem
     * @param {Function} [opts.onConfirm] - Callback ao confirmar
     * @param {Function} [opts.onCancel] - Callback ao cancelar
     * @param {string} [opts.confirmText] - Texto do botão confirmar
     * @param {string} [opts.cancelText] - Texto do botão cancelar
     */
    confirm: function (opts) {
      const content = document.createElement('div');
      content.className = 'popup-confirm-content';
      content.innerHTML = '<p class="popup-message">' + (opts.message || '') + '</p>';

      const actions = document.createElement('div');
      actions.className = 'popup-actions';

      const btnCancel = document.createElement('button');
      btnCancel.type = 'button';
      btnCancel.className = 'btn btn-ghost popup-btn-cancel';
      btnCancel.textContent = opts.cancelText || 'Cancelar';

      const btnConfirm = document.createElement('button');
      btnConfirm.type = 'button';
      btnConfirm.className = 'btn btn-next popup-btn-confirm';
      btnConfirm.textContent = opts.confirmText || 'Confirmar';

      actions.appendChild(btnCancel);
      actions.appendChild(btnConfirm);
      content.appendChild(actions);

      const instance = this.show({
        title: opts.title || 'Confirmar',
        content: content,
        closeOnBackdrop: false,
        onClose: opts.onCancel
      });

      btnCancel.addEventListener('click', function () {
        instance.close();
        if (typeof opts.onCancel === 'function') opts.onCancel();
      });

      btnConfirm.addEventListener('click', function () {
        instance.close();
        if (typeof opts.onConfirm === 'function') opts.onConfirm();
      });

      return instance;
    },

    /** Fecha o popup ativo */
    close: function () {
      const overlay = document.querySelector('.' + overlayClass);
      if (overlay) {
        overlay.style.display = 'none';
        overlay.classList.remove('popup-visible');
      }
    }
  };
})();
