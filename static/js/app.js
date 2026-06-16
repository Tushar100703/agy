// BigQuery Release Notes Explorer Client Application

// Application State
let releaseNotes = [];
let filteredNotes = [];
let searchTimeout = null;

// DOM Elements
const elements = {
    feed: document.getElementById('release-notes-feed'),
    skeleton: document.getElementById('skeleton-loader'),
    emptyState: document.getElementById('empty-state'),
    refreshBtn: document.getElementById('refresh-btn'),
    lastFetched: document.getElementById('last-fetched-time'),
    searchInput: document.getElementById('search-input'),
    clearSearchBtn: document.getElementById('clear-search'),
    filterPills: document.querySelectorAll('.filter-pill'),
    resultsCount: document.getElementById('results-count'),
    sortSelect: document.getElementById('sort-select'),
    resetFiltersBtn: document.getElementById('reset-filters-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    sunIcon: document.querySelector('.sun-icon'),
    moonIcon: document.querySelector('.moon-icon'),
    
    // Modal Elements
    tweetModal: document.getElementById('tweet-modal'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    closeModal: document.getElementById('close-modal'),
    cancelTweetBtn: document.getElementById('cancel-tweet-btn'),
    postTweetBtn: document.getElementById('post-tweet-btn'),
    charCounter: document.getElementById('char-counter'),
    charProgressRing: document.getElementById('char-progress-ring'),
    charWarning: document.getElementById('char-warning'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadReleaseNotes(false);
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh action
    elements.refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    
    // Search input
    elements.searchInput.addEventListener('input', () => {
        if (elements.searchInput.value.trim() !== "") {
            elements.clearSearchBtn.style.display = 'flex';
        } else {
            elements.clearSearchBtn.style.display = 'none';
        }
        
        // Debounce search
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(applyFilters, 200);
    });
    
    // Clear search
    elements.clearSearchBtn.addEventListener('click', () => {
        elements.searchInput.value = '';
        elements.clearSearchBtn.style.display = 'none';
        applyFilters();
    });
    
    // Filter pills
    elements.filterPills.forEach(pill => {
        pill.addEventListener('click', (e) => {
            elements.filterPills.forEach(p => p.classList.remove('active'));
            e.currentTarget.classList.add('active');
            applyFilters();
        });
    });
    
    // Sort control
    elements.sortSelect.addEventListener('change', applyFilters);
    
    // Reset filters empty state button
    elements.resetFiltersBtn.addEventListener('click', resetFilters);
    
    // Theme toggle
    elements.themeToggle.addEventListener('click', toggleTheme);
    
    // Modal actions
    elements.closeModal.addEventListener('click', hideTweetModal);
    elements.cancelTweetBtn.addEventListener('click', hideTweetModal);
    elements.tweetTextarea.addEventListener('input', updateCharCount);
    elements.postTweetBtn.addEventListener('click', submitTweet);
    
    // Close modal on click outside container
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            hideTweetModal();
        }
    });
}

// Fetch Release Notes
async function loadReleaseNotes(forceRefresh = false) {
    showLoading(true);
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        if (!response.ok) throw new Error('Failed to fetch release notes.');
        
        const data = await response.json();
        
        if (data.status === 'success') {
            releaseNotes = data.updates;
            elements.lastFetched.textContent = data.last_fetched;
            applyFilters();
        } else {
            showError('API returned an error: ' + data.message);
        }
    } catch (error) {
        console.error(error);
        showError('Error loading release notes. Please check if Flask server is running.');
    } finally {
        showLoading(false);
    }
}

// Show/Hide Loading Spinner & Skeleton
function showLoading(isLoading) {
    const spinner = elements.refreshBtn.querySelector('.spinner-icon');
    const statusDot = document.querySelector('.status-dot');
    
    if (isLoading) {
        spinner.classList.add('spinning');
        statusDot.classList.add('loading');
        elements.refreshBtn.disabled = true;
        elements.skeleton.style.display = 'flex';
        elements.feed.style.display = 'none';
        elements.emptyState.style.display = 'none';
    } else {
        spinner.classList.remove('spinning');
        statusDot.classList.remove('loading');
        elements.refreshBtn.disabled = false;
        elements.skeleton.style.display = 'none';
    }
}

// Display Error Toast or Inline
function showError(message) {
    showToast(message, 'error');
}

// Apply Filters, Search & Sort
function applyFilters() {
    const searchTerm = elements.searchInput.value.toLowerCase().trim();
    
    // Find active category
    const activePill = document.querySelector('.filter-pill.active');
    const activeCategory = activePill ? activePill.getAttribute('data-type') : 'all';
    
    // Filter
    filteredNotes = releaseNotes.filter(note => {
        // Category filter
        const matchesCategory = activeCategory === 'all' || note.type === activeCategory;
        
        // Search filter
        const textToSearch = `${note.date} ${note.type} ${note.plain_text}`.toLowerCase();
        const matchesSearch = searchTerm === "" || textToSearch.includes(searchTerm);
        
        return matchesCategory && matchesSearch;
    });
    
    // Sort
    const sortVal = elements.sortSelect.value;
    filteredNotes.sort((a, b) => {
        const dateA = new Date(a.updated_iso || a.date);
        const dateB = new Date(b.updated_iso || b.date);
        
        return sortVal === 'newest' ? dateB - dateA : dateA - dateB;
    });
    
    renderFeed();
}

// Reset Filters
function resetFilters() {
    elements.searchInput.value = '';
    elements.clearSearchBtn.style.display = 'none';
    elements.filterPills.forEach(p => p.classList.remove('active'));
    document.querySelector('.filter-pill[data-type="all"]').classList.add('active');
    elements.sortSelect.value = 'newest';
    applyFilters();
}

// Render Release Notes Cards
function renderFeed() {
    elements.feed.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        elements.feed.style.display = 'none';
        elements.emptyState.style.display = 'flex';
        elements.resultsCount.textContent = 'Showing 0 updates';
        return;
    }
    
    elements.emptyState.style.display = 'none';
    elements.feed.style.display = 'flex';
    elements.resultsCount.textContent = `Showing ${filteredNotes.length} update${filteredNotes.length === 1 ? '' : 's'}`;
    
    filteredNotes.forEach((note, index) => {
        const card = document.createElement('article');
        card.className = 'release-card';
        card.style.animationDelay = `${index * 0.05}s`;
        
        const typeClass = (note.type || '').toLowerCase();
        const badgeClass = ['feature', 'change', 'issue', 'deprecation'].includes(typeClass) ? typeClass : 'general';
        
        card.innerHTML = `
            <div class="card-header">
                <div class="card-header-left">
                    <span class="type-badge ${badgeClass}">${escapeHtml(note.type)}</span>
                    <span class="card-date">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        <span>${escapeHtml(note.date)}</span>
                    </span>
                </div>
                <div class="card-actions">
                    <button class="btn-card-action copy-link-btn" title="Copy link to this release note">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                        </svg>
                        <span>Copy Link</span>
                    </button>
                    <button class="btn-card-action tweet-btn" title="Draft a tweet about this update">
                        <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor">
                            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path>
                        </svg>
                        <span>Tweet</span>
                    </button>
                </div>
            </div>
            <div class="card-body">
                ${note.html}
            </div>
        `;
        
        // Add Copy Link Event
        card.querySelector('.copy-link-btn').addEventListener('click', () => {
            const anchor = note.link || `https://cloud.google.com/bigquery/docs/release-notes#${note.date.replace(/[\s,]+/g, '_')}`;
            copyToClipboard(anchor);
        });
        
        // Add Tweet Composer Event
        card.querySelector('.tweet-btn').addEventListener('click', () => {
            openTweetComposer(note);
        });
        
        elements.feed.appendChild(card);
    });
}

// Tweet Composer Logic
function openTweetComposer(note) {
    // Construct pre-formatted tweet text
    // Limit is 280. We need to leave space for tags and URL.
    const header = `📢 BigQuery (${note.date}) - ${note.type}:\n`;
    const targetUrl = note.link || 'https://cloud.google.com/bigquery/docs/release-notes';
    const footer = `\n\n#GCP #BigQuery\n${targetUrl}`;
    
    // Calculate space left for the body text
    const reserveLength = header.length + footer.length;
    const maxBodyLength = 280 - reserveLength;
    
    let bodyText = note.plain_text;
    if (bodyText.length > maxBodyLength) {
        bodyText = bodyText.substring(0, maxBodyLength - 3) + '...';
    }
    
    const initialTweet = `${header}${bodyText}${footer}`;
    
    elements.tweetTextarea.value = initialTweet;
    updateCharCount();
    
    elements.tweetModal.style.display = 'flex';
    elements.tweetTextarea.focus();
}

function hideTweetModal() {
    elements.tweetModal.style.display = 'none';
}

function updateCharCount() {
    const len = elements.tweetTextarea.value.length;
    const remaining = 280 - len;
    
    elements.charCounter.textContent = remaining;
    
    // Update progress ring
    const radius = 14;
    const circumference = 2 * Math.PI * radius; // 87.96
    
    elements.charProgressRing.style.strokeDasharray = `${circumference} ${circumference}`;
    
    // Percentage filled
    const percentage = Math.min((len / 280) * 100, 100);
    const strokeOffset = circumference - (percentage / 100) * circumference;
    elements.charProgressRing.style.strokeDashoffset = strokeOffset;
    
    // Style adjustments based on length
    if (remaining < 0) {
        // Over limit
        elements.charCounter.classList.add('error');
        elements.charCounter.classList.remove('warning');
        elements.charProgressRing.style.stroke = 'var(--color-issue)';
        elements.postTweetBtn.disabled = true;
        elements.charWarning.style.display = 'block';
    } else if (remaining <= 20) {
        // Getting close
        elements.charCounter.classList.add('warning');
        elements.charCounter.classList.remove('error');
        elements.charProgressRing.style.stroke = 'var(--color-deprecation)';
        elements.postTweetBtn.disabled = false;
        elements.charWarning.style.display = 'none';
    } else {
        // Normal
        elements.charCounter.classList.remove('warning', 'error');
        elements.charProgressRing.style.stroke = 'var(--color-feature)';
        elements.postTweetBtn.disabled = false;
        elements.charWarning.style.display = 'none';
    }
}

function submitTweet() {
    const tweetText = elements.tweetTextarea.value;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
    hideTweetModal();
    showToast('Redirected to X/Twitter draft!');
}

// Copy to clipboard helper
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Link copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy: ', err);
        showToast('Failed to copy link', 'error');
    });
}

// Show Notification Toast
function showToast(message, type = 'success') {
    elements.toastMessage.textContent = message;
    
    if (type === 'error') {
        elements.toast.style.backgroundColor = 'var(--color-issue)';
        elements.toast.style.color = '#ffffff';
    } else {
        elements.toast.style.backgroundColor = 'var(--text-primary)';
        elements.toast.style.color = 'var(--bg-color)';
    }
    
    elements.toast.style.display = 'block';
    // Small timeout to trigger CSS animation transition
    setTimeout(() => {
        elements.toast.classList.add('show');
    }, 10);
    
    // Hide toast
    setTimeout(() => {
        elements.toast.classList.remove('show');
        setTimeout(() => {
            elements.toast.style.display = 'none';
        }, 300); // matches transition time
    }, 2500);
}

// Theme management
function initTheme() {
    const savedTheme = localStorage.getItem('theme') || 'dark';
    setTheme(savedTheme);
}

function toggleTheme() {
    const currentTheme = document.body.classList.contains('dark-theme') ? 'dark' : 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
}

function setTheme(theme) {
    if (theme === 'dark') {
        document.body.classList.add('dark-theme');
        document.body.classList.remove('light-theme');
        elements.sunIcon.style.display = 'block';
        elements.moonIcon.style.display = 'none';
    } else {
        document.body.classList.add('light-theme');
        document.body.classList.remove('dark-theme');
        elements.sunIcon.style.display = 'none';
        elements.moonIcon.style.display = 'block';
    }
    localStorage.setItem('theme', theme);
}

// Helper to escape HTML tags for printing text safely
function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}
