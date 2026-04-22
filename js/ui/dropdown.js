/**
 * Dropdown - Componente de seleção customizado
 * Uso: Dropdown.create({ id, options, value, placeholder, onChange })
 */
(function () {
  'use strict';

  window.Dropdown = {
    /**
     * Cria um dropdown customizado
     * @param {Object} opts
     * @param {string} opts.id - ID do elemento
     * @param {Array<{value: string, label: string}>} opts.options - Opções [{value, label}]
     * @param {string} [opts.value] - Valor selecionado
     * @param {string} [opts.placeholder] - Texto quando vazio
     * @param {Function} [opts.onChange] - Callback (value, label) ao mudar
     * @param {string} [opts.className] - Classes CSS adicionais
     * @returns {HTMLElement}
     */
    create: function (opts) {
      const id = opts.id || 'dropdown-' + Date.now();
      const options = opts.options || [];
      const value = opts.value || '';
      const placeholder = opts.placeholder || 'Selecione...';
      const onChange = opts.onChange || function () {};
      const className = opts.className || '';

      const container = document.createElement('div');
      container.className = 'dropdown-wrapper ' + className;

      const selected = document.createElement('button');
      selected.type = 'button';
      selected.className = 'dropdown-trigger';
      selected.setAttribute('aria-haspopup', 'listbox');
      selected.setAttribute('aria-expanded', 'false');

      const selectedLabel = document.createElement('span');
      selectedLabel.className = 'dropdown-label';
      const current = options.find(function (o) { return String(o.value) === String(value); });
      selectedLabel.textContent = current ? current.label : placeholder;

      const arrow = document.createElement('span');
      arrow.className = 'dropdown-arrow';
      arrow.innerHTML = '▾';

      selected.appendChild(selectedLabel);
      selected.appendChild(arrow);

      const list = document.createElement('ul');
      list.className = 'dropdown-list';
      list.setAttribute('role', 'listbox');
      list.style.display = 'none';

      options.forEach(function (opt) {
        const li = document.createElement('li');
        li.className = 'dropdown-option';
        li.setAttribute('role', 'option');
        li.dataset.value = opt.value;
        li.textContent = opt.label;
        if (String(opt.value) === String(value)) {
          li.classList.add('selected');
        }
        list.appendChild(li);
      });

      container.appendChild(selected);
      container.appendChild(list);

      function close() {
        list.style.display = 'none';
        selected.setAttribute('aria-expanded', 'false');
        container.classList.remove('dropdown-open');
      }

      function open() {
        list.style.display = 'block';
        selected.setAttribute('aria-expanded', 'true');
        container.classList.add('dropdown-open');
      }

      function select(val, label) {
        selectedLabel.textContent = label || placeholder;
        list.querySelectorAll('.dropdown-option').forEach(function (el) {
          el.classList.toggle('selected', String(el.dataset.value) === String(val));
        });
        onChange(val, label);
        close();
      }

      selected.addEventListener('click', function (e) {
        e.stopPropagation();
        if (container.classList.contains('dropdown-open')) {
          close();
        } else {
          open();
        }
      });

      list.querySelectorAll('.dropdown-option').forEach(function (li) {
        li.addEventListener('click', function (e) {
          e.stopPropagation();
          select(li.dataset.value, li.textContent);
        });
      });

      document.addEventListener('click', function () {
        close();
      });

      container.addEventListener('click', function (e) {
        e.stopPropagation();
      });

      // API pública
      container.getValue = function () {
        const sel = list.querySelector('.dropdown-option.selected');
        return sel ? sel.dataset.value : '';
      };

      container.setValue = function (val) {
        const opt = options.find(function (o) { return String(o.value) === String(val); });
        if (opt) select(opt.value, opt.label);
      };

      return container;
    }
  };
})();
