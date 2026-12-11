// API Client for Q Apartments Inventar

class APIClient {
  constructor(baseURL) {
    this.baseURL = baseURL;
    this.token = localStorage.getItem('inventar_auth_token');
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('inventar_auth_token', token);
    } else {
      localStorage.removeItem('inventar_auth_token');
    }
  }

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (this.token && !endpoint.includes('/auth/')) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const response = await fetch(`${this.baseURL}${endpoint}`, {
      ...options,
      headers
    });

    if (!response.ok) {
      let message = 'Request failed';
      try {
        const error = await response.json();
        message = error.error || message;
      } catch (_) { /* ignore */ }
      throw new Error(message);
    }

    return response.json();
  }

  async login(username, password) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    this.setToken(data.token);
    return data;
  }

  async getConfig() {
    return this.request('/api/config');
  }

  async updateConfig(catalog, sections, meta) {
    return this.request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ catalog, sections, meta })
    });
  }

  async resetCatalog() {
    return this.request('/api/config/reset-catalog', { method: 'POST' });
  }

  async getUsers() {
    return this.request('/api/users');
  }

  async addUser(username, password) {
    return this.request('/api/users', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  }

  async deleteUser(username) {
    return this.request(`/api/users/${username}`, { method: 'DELETE' });
  }

  async getApartments() {
    return this.request('/api/apartments');
  }

  async saveApartment(number, data) {
    return this.request(`/api/apartments/${number}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteApartment(number) {
    return this.request(`/api/apartments/${number}`, { method: 'DELETE' });
  }

  async renameApartment(oldNumber, newNumber) {
    return this.request(`/api/apartments/${oldNumber}/rename`, {
      method: 'PATCH',
      body: JSON.stringify({ newNumber })
    });
  }
}
