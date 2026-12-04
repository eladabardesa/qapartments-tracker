// API Client for Q Apartments Tracker

class APIClient {
  constructor(baseURL) {
    this.baseURL = baseURL;
    this.token = localStorage.getItem('auth_token');
  }

  setToken(token) {
    this.token = token;
    if (token) {
      localStorage.setItem('auth_token', token);
    } else {
      localStorage.removeItem('auth_token');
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

    try {
      const response = await fetch(`${this.baseURL}${endpoint}`, {
        ...options,
        headers
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Request failed');
      }

      return await response.json();
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  // Auth
  async login(username, password) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    this.setToken(data.token);
    return data;
  }

  // Config
  async getConfig() {
    return this.request('/api/config');
  }

  async updateConfig(devices, sections) {
    return this.request('/api/config', {
      method: 'PUT',
      body: JSON.stringify({ devices, sections })
    });
  }

  // Users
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
    return this.request(`/api/users/${username}`, {
      method: 'DELETE'
    });
  }

  // Apartments
  async getApartments() {
    return this.request('/api/apartments');
  }

  async getApartment(number) {
    return this.request(`/api/apartments/${number}`);
  }

  async saveApartment(number, data) {
    return this.request(`/api/apartments/${number}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteApartment(number) {
    return this.request(`/api/apartments/${number}`, {
      method: 'DELETE'
    });
  }

  async renameApartment(oldNumber, newNumber) {
    return this.request(`/api/apartments/${oldNumber}/rename`, {
      method: 'PATCH',
      body: JSON.stringify({ newNumber })
    });
  }
}
