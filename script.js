document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // 0. 完美版 CSV 解析工具 (支援模糊對應與多重標題過濾)
    // ==========================================
    function parseCSV(csvText) {
        csvText = csvText.replace(/^\uFEFF/, '').trim();
        if (!csvText) return [];

        const rows = [];
        let currentRow = [];
        let currentCell = '';
        let inQuote = false;

        for (let i = 0; i < csvText.length; i++) {
            let char = csvText[i];
            let nextChar = csvText[i + 1];
            if (char === '"') {
                if (inQuote && nextChar === '"') {
                    currentCell += '"'; i++; 
                } else { inQuote = !inQuote; }
            } else if (char === ',' && !inQuote) {
                currentRow.push(currentCell); currentCell = '';
            } else if ((char === '\r' || char === '\n') && !inQuote) {
                if (char === '\r' && nextChar === '\n') { i++; }
                currentRow.push(currentCell); rows.push(currentRow);
                currentRow = []; currentCell = '';
            } else { currentCell += char; }
        }
        if (currentCell || currentRow.length > 0) {
            currentRow.push(currentCell); rows.push(currentRow);
        }

        // --- 尋找標頭列 ---
        let headerLineIdx = -1;
        let headers = [];
        for (let i = 0; i < Math.min(rows.length, 15); i++) {
            const row = rows[i].map(h => h.trim().toLowerCase());
            // 只要標列中包含這些關鍵字之一，就認定為標頭列
            if (row.some(h => h.includes('name') || h.includes('title') || h.includes('姓名') || h.includes('職務'))) {
                headerLineIdx = i;
                headers = row;
                break; 
            }
        }

        if (headerLineIdx === -1) {
            throw new Error('找不到 CSV 標題列');
        }

        const data = [];
        for (let i = headerLineIdx + 1; i < rows.length; i++) {
            const row = rows[i];
            if (row.join('').trim() === '') continue;

            const obj = {};
            // 將原始 header 與 row 進行對應
            headers.forEach((h, index) => {
                const val = row[index] ? row[index].trim() : '';
                obj[h] = val;
            });

            // 💡 智慧對應：使用 includes 檢查標頭關鍵字
            const findVal = (keywords) => {
                const targetKey = Object.keys(obj).find(k => keywords.some(key => k.includes(key)));
                return targetKey ? obj[targetKey] : '';
            };

            const finalObj = {
                title: findVal(['title', '標題', '名稱']),
                date: findVal(['date', '日期']),
                author: findVal(['author', '發布者', '單位']),
                number: findVal(['number', '字號']),
                content: findVal(['content', '內文', '內容']),
                tags: findVal(['tags', '標籤']),
                link: findVal(['link', 'url', '網址', '連結', '更多資訊']),
                version: findVal(['version', '版本']),
                category: findVal(['category', '類別', '組別']),
                name: findVal(['name', '姓名']),
                role: findVal(['role', '職稱', '職務']),
                image: findVal(['image', '照片', '圖片', '相片']),
                email: findVal(['email', '信箱', '郵件'])
            };

            // 防呆：如果資料內容剛好等於英文標頭(如 name)，則略過
            if (finalObj.name === 'name' || finalObj.title === 'title' || (!finalObj.name && !finalObj.title)) continue;

            data.push(finalObj);
        }
        return data;
    }

    const SHEET_BASE_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSE8Ds0bstbH-kJi4meUcfsJzg32Tvh_RoHXNrgHiPHu3OGY1eqt0LUs0302YzKKCrhjUPUDoOTYkrA/pub';

    async function fetchCSV(url) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Google Sheets 回應 ${response.status}`);
        }

        const csv = await response.text();
        if (!csv.trim()) {
            throw new Error('Google Sheets 回傳空白資料');
        }
        return csv;
    }

    function escapeHTML(value = '') {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function showLoadError(spinner, container, message) {
        if (spinner) spinner.style.display = 'none';
        container.innerHTML = '';

        const errorBox = document.createElement('div');
        errorBox.className = 'load-error';

        const text = document.createElement('p');
        text.textContent = message;

        const retryButton = document.createElement('button');
        retryButton.type = 'button';
        retryButton.className = 'retry-btn';
        retryButton.innerHTML = '<i class="fa-solid fa-rotate-right"></i> 重新載入';
        retryButton.addEventListener('click', () => window.location.reload());

        errorBox.append(text, retryButton);
        container.appendChild(errorBox);
    }

    function addKeyboardActivation(element, callback) {
        element.setAttribute('role', 'button');
        element.tabIndex = 0;
        element.addEventListener('click', callback);
        element.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                callback();
            }
        });
    }

    function renderPagination(controls, totalItems, perPage, currentPage, onPageChange) {
        controls.innerHTML = '';
        const totalPages = Math.ceil(totalItems / perPage);
        if (totalPages <= 1) return;

        for (let page = 1; page <= totalPages; page++) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `page-btn${page === currentPage ? ' active' : ''}`;
            button.textContent = page;
            button.setAttribute('aria-label', `前往第 ${page} 頁`);
            if (page === currentPage) button.setAttribute('aria-current', 'page');
            button.addEventListener('click', () => onPageChange(page));
            controls.appendChild(button);
        }
    }

    function normalizeAnnouncementHTML(content = '') {
        return content
            .replace(/<a([^>]*?)\s+(https?:\/\/[^\s>]+)([^>]*)>/gi, (match, before, url, after) => {
                if (/\bhref\s*=/i.test(match)) return match;
                return `<a${before} href="${escapeHTML(url.replace(/["']/g, ''))}"${after}>`;
            })
            .replace(/\n/g, '<br>');
    }

    // ==========================================
    // 1. 手機版選單切換
    // ==========================================
    const hamburger = document.querySelector('.hamburger');
    const navMenu = document.querySelector('.nav-menu');
    if (hamburger && navMenu) {
        hamburger.addEventListener('click', () => {
            const isOpen = navMenu.classList.toggle('active');
            hamburger.setAttribute('aria-expanded', String(isOpen));
            hamburger.setAttribute('aria-label', isOpen ? '關閉導覽選單' : '開啟導覽選單');
            const icon = hamburger.querySelector('i');
            icon.classList.toggle('fa-bars');
            icon.classList.toggle('fa-xmark');
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && navMenu.classList.contains('active')) {
                hamburger.click();
                hamburger.focus();
            }
        });
    }

    // ==========================================
    // 2. 公告系統邏輯
    // ==========================================
    const announcementsList = document.getElementById('announcements-list');
    if (announcementsList) {
        const loadingSpinner = document.getElementById('loading-spinner');
        const paginationControls = document.getElementById('pagination-controls');
        const modal = document.getElementById('announcement-modal');
        const closeButton = document.querySelector('.close-button');

        const ANNOUNCEMENTS_URL = SHEET_BASE_URL + '?gid=0&single=true&output=csv&t=' + Date.now(); 

        fetchCSV(ANNOUNCEMENTS_URL).then(csv => {
            const allAnnouncements = parseCSV(csv).map(item => {
                item.tags = item.tags ? item.tags.split(/,|，|、/).map(t => t.trim()).filter(t => t) : [];
                return item;
            });
            loadingSpinner.style.display = 'none';
            if (allAnnouncements.length > 0) {
                renderAnnouncements(allAnnouncements, 1);
            } else {
                announcementsList.innerHTML = '<p style="text-align:center;">目前沒有公告。</p>';
            }
        }).catch(error => {
            console.error('公告載入失敗：', error);
            paginationControls.innerHTML = '';
            showLoadError(loadingSpinner, announcementsList, '公告目前無法載入，請稍後再試。');
        });

        function renderAnnouncements(data, page) {
            announcementsList.innerHTML = '';
            const perPage = 6;
            const items = data.slice((page-1)*perPage, page*perPage);
            items.forEach(item => {
                const div = document.createElement('div');
                div.className = 'ann-item';
                const tagsHtml = item.tags.map(tag => `<span>${escapeHTML(tag)}</span>`).join('');
                div.innerHTML = `
                    <div class="ann-title">${escapeHTML(item.title)}</div>
                    <div class="ann-meta">
                        <span class="ann-date"><i class="fa-regular fa-calendar-check"></i> ${escapeHTML(item.date)}</span>
                        <span class="ann-author">｜ ${escapeHTML(item.author)}</span>
                        ${item.number ? `<span>｜ ${escapeHTML(item.number)}</span>` : ''}
                    </div>
                    <div class="ann-tags-wrapper">${tagsHtml}</div>
                `;

                const openAnnouncement = () => {
                    document.getElementById('modal-title').textContent = item.title;
                    document.getElementById('modal-date').textContent = `${item.date} | ${item.author}`;
                    const modalBody = document.getElementById('modal-body');
                    modalBody.innerHTML = normalizeAnnouncementHTML(item.content);
                    modalBody.querySelectorAll('a').forEach(link => {
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                    });
                    modal.style.display = 'flex';
                    closeButton?.focus();
                };

                addKeyboardActivation(div, openAnnouncement);
                announcementsList.appendChild(div);
            });

            renderPagination(paginationControls, data.length, perPage, page, (nextPage) => {
                renderAnnouncements(data, nextPage);
                document.getElementById('announcements').scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }

        const closeModal = () => {
            modal.style.display = 'none';
        };

        if (closeButton) closeButton.addEventListener('click', closeModal);
        modal.addEventListener('click', (event) => {
            if (event.target === modal) closeModal();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && modal.style.display === 'flex') closeModal();
        });
    }

    // ==========================================
    // 3. 檔案專區操作
    // ==========================================
    const filesList = document.getElementById('files-list');
    if (filesList) {
        const FILES_URL = SHEET_BASE_URL + '?gid=406984821&single=true&output=csv&t=' + Date.now();
        const loadingSpinner = document.getElementById('loading-spinner');
        fetchCSV(FILES_URL).then(csv => {
            const allFiles = parseCSV(csv);
            loadingSpinner.style.display = 'none';
            if (!allFiles.length) {
                filesList.innerHTML = '<p class="empty-state">目前沒有檔案。</p>';
                return;
            }

            allFiles.forEach(item => {
                const div = document.createElement('div');
                div.className = 'file-item';
                const tagsHtml = item.tags
                    ? item.tags.split(/,|，|、/).map(tag => `<span class="tag-badge">${escapeHTML(tag.trim())}</span>`).join('')
                    : '';
                div.innerHTML = `
                    <div class="file-icon-box"><i class="fa-solid fa-file"></i></div>
                    <div class="file-content">
                        <div class="file-title">${escapeHTML(item.title)} ${item.version ? `(${escapeHTML(item.version)})` : ''}</div>
                        <div class="file-tags">${tagsHtml}</div>
                    </div>
                `;
                addKeyboardActivation(div, () => {
                    if (item.link) {
                        const openedWindow = window.open(item.link, '_blank', 'noopener,noreferrer');
                        if (openedWindow) openedWindow.opener = null;
                    } else {
                        alert('暫無連結');
                    }
                });
                filesList.appendChild(div);
            });
        }).catch(error => {
            console.error('檔案載入失敗：', error);
            showLoadError(loadingSpinner, filesList, '檔案目前無法載入，請稍後再試。');
        });
    }

    // ==========================================
    // 4. 幹部介紹 (修正分類過濾邏輯)
    // ==========================================
    const teamMainList = document.getElementById('team-main-list');
    const teamAdminList = document.getElementById('team-admin-list');

    if (teamMainList && teamAdminList) {
        const TEAM_URL = SHEET_BASE_URL + '?gid=683145411&single=true&output=csv&t=' + Date.now(); 
        document.getElementById('loading-spinner').style.display = 'block';

        const loadingSpinner = document.getElementById('loading-spinner');
        fetchCSV(TEAM_URL).then(csv => {
            const data = parseCSV(csv);
            loadingSpinner.style.display = 'none';

            // 使用 includes 確保即使 category 標頭很長也能抓到
            const mainTeam = data.filter(m => m.category && m.category.toLowerCase().includes('main'));
            const adminTeam = data.filter(m => m.category && m.category.toLowerCase().includes('admin'));

            renderTeamCards(mainTeam, teamMainList);
            renderTeamCards(adminTeam, teamAdminList);
        }).catch(err => {
            console.error('團隊資料載入失敗：', err);
            teamAdminList.innerHTML = '';
            showLoadError(loadingSpinner, teamMainList, '團隊資料目前無法載入，請稍後再試。');
        });

        function renderTeamCards(members, container) {
            container.innerHTML = members.length ? '' : '<p class="empty-state">目前尚無資料</p>';
            members.forEach(member => {
                const div = document.createElement('div');
                div.className = 'card team-card';
                const imageHtml = member.image 
                    ? `<img src="${escapeHTML(member.image)}" alt="${escapeHTML(member.name)}" class="profile-img" onerror="this.remove()">`
                    : `<div class="profile-placeholder"></div>`;

                div.innerHTML = `
                    <div class="profile-box">${imageHtml}</div>
                    <h3>${escapeHTML(member.name)}</h3>
                    <p class="team-role">${escapeHTML(member.role)}</p>
                    ${member.email ? `<div class="team-contact"><a href="mailto:${escapeHTML(member.email)}"><i class="fa-solid fa-envelope"></i> Email</a></div>` : ''}
                    ${member.link ? `<a href="${escapeHTML(member.link)}" class="team-more-btn" target="_blank" rel="noopener noreferrer">更多資訊 <i class="fa-solid fa-arrow-right"></i></a>` : ''}
                `;
                container.appendChild(div);
            });
        }
    }
});
