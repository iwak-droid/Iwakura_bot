'use strict';

/** Kesalahan yang pesannya aman dan berguna untuk ditampilkan ke pengguna. */
class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
  }
}

module.exports = { UserError };
