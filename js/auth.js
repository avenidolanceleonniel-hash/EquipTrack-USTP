const API_URL = window.EQUIPTRACK_API_BASE;

const EquipTrackAuth = {
    getToken() {
        return sessionStorage.getItem('equiptrack_token');
    },

    getUser() {
        const savedUser = sessionStorage.getItem('equiptrack_user');

        try {
            return savedUser ? JSON.parse(savedUser) : null;
        } catch {
            return null;
        }
    },

    clearSession() {
        sessionStorage.removeItem('equiptrack_token');
        sessionStorage.removeItem('equiptrack_user');
    },

    async protectDashboard(requiredRoles) {
        const token = this.getToken();

        if (!token) {
            window.location.replace('../login.html');
            return;
        }

        try {
            const response = await fetch(`${API_URL}/auth/me`, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Session expired.');
            }

            const user = data.user;

            const allowedRoles = Array.isArray(requiredRoles)
                ? requiredRoles
                : [requiredRoles];

            if (!allowedRoles.includes(user.role)) {
                const dashboards = {
                    Admin: '../admin/dashboard.html',
                    Staff: '../staff/dashboard.html',
                    Student: '../student/dashboard.html'
                };

                const destination = dashboards[user.role];

                if (destination) {
                    window.location.replace(destination);
                } else {
                    this.clearSession();
                    window.location.replace('../login.html');
                }

                return;
            }

            sessionStorage.setItem(
                'equiptrack_user',
                JSON.stringify(user)
            );

            // Update the account name on every shared page
            const usernameDisplay =
                document.getElementById('currentUserName') ||
                document.querySelector('.topbar-user span:not(.avatar)');

            const avatarDisplay =
                document.querySelector('.topbar-user .avatar');

            const displayName = user.username || user.role || 'User';

            if (usernameDisplay) {
                usernameDisplay.textContent = displayName;
            }

            if (avatarDisplay) {
                avatarDisplay.textContent = displayName.charAt(0).toUpperCase();
            }

            // Adjust navigation for Staff accounts
            if (user.role === 'Staff') {
                const adminOnlyLinks = [
                    'students.html',
                    'staff.html',
                    'categories.html',
                    'equipment.html',
                    'settings.html'
                ];

                document.querySelectorAll('.side-nav a').forEach(link => {
                    const href = link.getAttribute('href') || '';

                    if (adminOnlyLinks.some(page => href.endsWith(page))) {
                        link.style.display = 'none';
                    }

                    if (href === '../admin/dashboard.html') {
                        link.setAttribute('href', '../staff/dashboard.html');
                    }
                });

                document.querySelectorAll('.sidebar .brand').forEach(link => {
                    if (link.getAttribute('href') === '../admin/dashboard.html') {
                        link.setAttribute('href', '../staff/dashboard.html');
                    }
                });
            }

        } catch (error) {
            console.error('Dashboard authentication failed:', error);

            this.clearSession();
            window.location.replace('../login.html');
        }
    },

    async logout() {
        const token = this.getToken();

        if (!confirm('Are you sure you want to log out?')) {
            return;
        }

        try {
            if (token) {
                await fetch(`${API_URL}/auth/logout`, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });
            }
        } catch (error) {
            console.error('Logout request failed:', error);
        } finally {
            this.clearSession();
            window.location.replace('../login.html');
        }
    }
};

window.EquipTrackAuth = EquipTrackAuth;

document.addEventListener('DOMContentLoaded', () => {
    const requiredRole = document.body.dataset.requiredRole;
    const allowedRoles = document.body.dataset.allowedRoles;

    if (allowedRoles) {
        EquipTrackAuth.protectDashboard(
            allowedRoles.split(',').map(role => role.trim())
        );
    } else if (requiredRole) {
        EquipTrackAuth.protectDashboard(requiredRole);
    }

    document.querySelectorAll('[data-logout]').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            EquipTrackAuth.logout();
        });
    });

    const form = document.getElementById('loginForm');
    const password = document.getElementById('password');
    const toggle = document.getElementById('togglePassword');
    const message = document.getElementById('loginMessage');
    const loginButton = document.getElementById('loginButton');

    if (toggle && password) {
        toggle.addEventListener('click', () => {
            const show = password.type === 'password';

            password.type = show ? 'text' : 'password';
            toggle.textContent = show ? 'Hide' : 'Show';
        });
    }

    if (form) {
        form.addEventListener('submit', async event => {
            event.preventDefault();

            const role = document.getElementById('role').value;
            const username = document.getElementById('username').value.trim();
            const passwordValue = password.value;

            message.textContent = 'Signing in...';
            message.style.color = '#fbbf24';

            loginButton.disabled = true;
            loginButton.textContent = 'Please wait...';

            try {
                const response = await fetch(`${API_URL}/auth/login`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        username,
                        password: passwordValue
                    })
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.message || 'Login failed.');
                }

                if (data.user.role !== role) {
                    throw new Error(
                        'The selected account type does not match your account.'
                    );
                }

                sessionStorage.setItem('equiptrack_token', data.token);

                sessionStorage.setItem(
                    'equiptrack_user',
                    JSON.stringify(data.user)
                );

                message.textContent = 'Login successful! Redirecting...';
                message.style.color = '#22c55e';

                const dashboards = {
                    Admin: 'admin/dashboard.html',
                    Staff: 'staff/dashboard.html',
                    Student: 'student/dashboard.html'
                };

                window.location.replace(dashboards[data.user.role]);

            } catch (error) {
                message.textContent = error.message;
                message.style.color = '#ef4444';

            } finally {
                loginButton.disabled = false;
                loginButton.textContent = 'Sign In';
            }
        });
    }
});


