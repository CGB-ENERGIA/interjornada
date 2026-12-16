'use strict';
module.exports = require('../lib/api')(require('../lib/pg'), () => process.env.ADMIN_SENHA);
