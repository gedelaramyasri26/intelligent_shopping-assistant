
(() => {
    const key = 'shopAnalyticsV2';
    let rows = [];

    try {
        const value = JSON.parse(
            localStorage.getItem(key) || '[]'
        );

        if (Array.isArray(value)) {
            rows = value;
        }
    } catch (error) {
        console.warn('Analytics data unavailable', error);
    }

    const searches = rows.filter(r => r.type === 'search');
    const clicks = rows.filter(r => r.type === 'click');

    const stats = [
        ['Searches', searches.length],
        ['Offer clicks', clicks.length],
        ['Camera searches', searches.filter(
            r => r.mode === 'camera'
        ).length],
        ['Voice searches', searches.filter(
            r => r.mode === 'voice'
        ).length]
    ];

    const statsContainer = document.getElementById('stats');

    if (statsContainer) {
        statsContainer.replaceChildren();

        for (const [label, count] of stats) {
            const card = document.createElement('div');
            const small = document.createElement('small');
            const strong = document.createElement('strong');

            small.textContent = label;
            strong.textContent = count;

            card.append(small, strong);
            statsContainer.append(card);
        }
    }

    function group(items, field) {
        const map = new Map();

        for (const r of items) {
            const k = field(r) || 'Unknown';
            map.set(k, (map.get(k) || 0) + 1);
        }

        return [...map];
    }

    function getTopItems(items, fn) {
        return group(items, fn)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10);
    }

    function chart(id, entries, type, label) {
        const canvas = document.getElementById(id);

        if (!canvas) return;

        if (!entries.length || typeof Chart === 'undefined') {
            const p = document.createElement('p');

            p.textContent = !entries.length
                ? 'No activity yet. Search products or click offers in this browser.'
                : 'Chart library unavailable. Check internet connection.';

            p.style.textAlign = 'center';
            p.style.color = '#64748b';
            p.style.padding = '40px';

            canvas.replaceWith(p);
            return;
        }

        const colors = [
            '#6366f1',
            '#14b8a6',
            '#f59e0b',
            '#ec4899',
            '#38bdf8',
            '#8b5cf6',
            '#22c55e',
            '#ef4444',
            '#0ea5e9',
            '#f97316'
        ];

        const existingChart = Chart.getChart(canvas);

        if (existingChart) {
            existingChart.destroy();
        }

        new Chart(canvas, {
            type: type,

            data: {
                labels: entries.map(x => x[0]),

                datasets: [{
                    label: label,
                    data: entries.map(x => x[1]),

                    backgroundColor: entries.map(
                        (_, i) => colors[i % colors.length]
                    ),

                    borderColor: '#6366f1',
                    borderWidth: 2,
                    borderRadius: 6,
                    tension: 0.3,
                    fill: type === 'line'
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        display: type === 'doughnut' ||
                                 type === 'pie',
                        position: 'bottom'
                    }
                },

                ...(type === 'bar' || type === 'line'
                    ? {
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: {
                                    precision: 0
                                }
                            }
                        }
                    }
                    : {})
            }
        });
    }

    // Most clicked products
    chart(
        'popular',
        getTopItems(clicks, r => r.name || r.product),
        'bar',
        'Offer clicks'
    );

    // Most searched products
    chart(
        'searches',
        getTopItems(searches, r => r.name),
        'bar',
        'Searches'
    );

    // Shopping platforms
    chart(
        'platforms',
        getTopItems(clicks, r => r.platform),
        'doughnut',
        'Clicks'
    );

    // Search methods
    chart(
        'methods',
        getTopItems(searches, r => r.mode),
        'doughnut',
        'Searches'
    );

    // Daily search activity
    chart(
        'daily',
        group(searches, r => String(r.date).slice(0, 10))
            .sort((a, b) => a[0].localeCompare(b[0]))
            .slice(-14),
        'line',
        'Searches (UTC)'
    );

    // Recent activity
    const recent = document.getElementById('recent');

    if (recent) {
        recent.replaceChildren();

        for (const r of rows.slice(-30).reverse()) {
            const tr = document.createElement('tr');

            const values = [
                r.product || r.name || 'Unknown',
                r.type === 'search'
                    ? r.mode + ' search'
                    : 'Offer click',
                new Date(r.date).toLocaleString()
            ];

            for (const value of values) {
                const td = document.createElement('td');
                td.textContent = value;
                tr.append(td);
            }

            recent.append(tr);
        }
    }

    // Clear analytics
    const clearButton =
        document.getElementById('clearAnalytics');

    if (clearButton) {
        clearButton.onclick = () => {
            if (confirm('Clear activity from this browser?')) {
                localStorage.removeItem(key);
                location.reload();
            }
        };
    }

    // Automatically update dashboard
    window.addEventListener('storage', e => {
        if (e.key === key || e.key === null) {
            location.reload();
        }
    });

})();

