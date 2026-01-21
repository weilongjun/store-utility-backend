import Joi from 'joi';

// 用户验证规则
export const userValidation = {
  create: Joi.object({
    username: Joi.string().min(3).max(50).required().messages({
      'string.min': '用户名至少3个字符',
      'string.max': '用户名最多50个字符',
      'any.required': '用户名不能为空'
    }),
    password: Joi.string().min(6).max(100).required().messages({
      'string.min': '密码至少6个字符',
      'string.max': '密码最多100个字符',
      'any.required': '密码不能为空'
    }),
    real_name: Joi.string().min(2).max(100).required().messages({
      'string.min': '真实姓名至少2个字符',
      'string.max': '真实姓名最多100个字符',
      'any.required': '真实姓名不能为空'
    }),
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).optional().messages({
      'string.pattern.base': '请输入有效的手机号码'
    }),
    email: Joi.string().email().optional().messages({
      'string.email': '请输入有效的邮箱地址'
    }),
    role: Joi.string().valid('admin', 'manager', 'staff').required().messages({
      'any.only': '角色必须是admin、manager或staff',
      'any.required': '角色不能为空'
    }),
    store_id: Joi.number().integer().positive().optional()
  }),

  login: Joi.object({
    username: Joi.string().required().messages({
      'any.required': '用户名不能为空'
    }),
    password: Joi.string().required().messages({
      'any.required': '密码不能为空'
    })
  }),

  update: Joi.object({
    real_name: Joi.string().min(2).max(100).optional(),
    phone: Joi.string().pattern(/^1[3-9]\d{9}$/).allow('').optional().messages({
      'string.pattern.base': '请输入有效的手机号码'
    }),
    email: Joi.string().email().allow('').optional().messages({
      'string.email': '请输入有效的邮箱地址'
    }),
    role: Joi.string().valid('admin', 'manager', 'staff').optional(),
    store_id: Joi.number().integer().positive().allow(null).optional(),
    status: Joi.string().valid('active', 'inactive').optional()
  })
};

// 门店验证规则
export const storeValidation = {
  create: Joi.object({
    name: Joi.string().min(2).max(200).required().messages({
      'string.min': '门店名称至少2个字符',
      'string.max': '门店名称最多200个字符',
      'any.required': '门店名称不能为空'
    }),
    address: Joi.string().min(5).max(500).required().messages({
      'string.min': '地址至少5个字符',
      'string.max': '地址最多500个字符',
      'any.required': '地址不能为空'
    }),
    contact_person: Joi.string().min(2).max(100).required().messages({
      'string.min': '联系人至少2个字符',
      'string.max': '联系人最多100个字符',
      'any.required': '联系人不能为空'
    }),
    contact_phone: Joi.string().pattern(/^1[3-9]\d{9}$/).required().messages({
      'string.pattern.base': '请输入有效的手机号码',
      'any.required': '联系电话不能为空'
    }),
    area: Joi.number().positive().optional().messages({
      'number.positive': '面积必须大于0'
    }),
    rent_per_sqm: Joi.number().positive().optional().messages({
      'number.positive': '每平米租金必须大于0'
    }),
    region: Joi.string().min(2).max(100).optional(),
    start_date: Joi.date().optional(),
    end_date: Joi.date().optional(),
    remark: Joi.string().allow('').max(500).optional(),
    // 可选字段，服务层会自动生成
    store_code: Joi.string().optional(),
    manager_id: Joi.number().integer().positive().optional()
  }),

  update: Joi.object({
    name: Joi.string().min(2).max(200).optional(),
    store_code: Joi.string().min(2).max(50).optional(),
    address: Joi.string().min(5).max(500).optional(),
    contact_person: Joi.string().min(2).max(100).optional(),
    contact_phone: Joi.string().pattern(/^1[3-9]\d{9}$/).optional(),
    region: Joi.string().min(2).max(100).optional(),
    status: Joi.string().valid('active', 'inactive').optional(),
    area: Joi.number().positive().optional(),
    rent_per_sqm: Joi.number().positive().optional(),
    start_date: Joi.date().optional(),
    end_date: Joi.date().optional(),
    remark: Joi.string().allow('').max(500).optional(),
    manager_id: Joi.number().integer().positive().optional()
  })
};

// 水电费记录验证规则
export const utilityValidation = {
  create: Joi.object({
    store_id: Joi.number().integer().positive().optional().messages({
      'number.positive': '门店ID必须大于0'
    }),
    store_name: Joi.string().min(1).max(100).optional().messages({
      'string.min': '门店名称至少1个字符',
      'string.max': '门店名称最多100个字符'
    }),
    record_date: Joi.date().required().messages({
      'any.required': '记录日期不能为空'
    }),
    year_month: Joi.string().pattern(/^\d{4}-\d{2}$/).optional().messages({
      'string.pattern.base': '年月格式必须为YYYY-MM'
    }),
    water_usage: Joi.number().min(0).required().messages({
      'number.min': '用水量不能小于0',
      'any.required': '用水量不能为空'
    }),
    water_price: Joi.number().min(0).optional().messages({
      'number.min': '水费单价不能小于0'
    }),
    electricity_usage: Joi.number().min(0).required().messages({
      'number.min': '用电量不能小于0',
      'any.required': '用电量不能为空'
    }),
    electricity_price: Joi.number().min(0).optional().messages({
      'number.min': '电费单价不能小于0'
    }),
    water_cost: Joi.number().min(0).optional(),
    electricity_cost: Joi.number().min(0).optional(),
    total_cost: Joi.number().min(0).optional(),
    payment_status: Joi.string().valid('pending', 'paid', 'overdue').optional(),
    remark: Joi.string().max(500).optional().messages({
      'string.max': '备注最多500个字符'
    }),
    notes: Joi.string().allow('').max(500).optional().messages({
      'string.max': '备注最多500个字符'
    })
  }).custom((value, helpers) => {
    // 自定义验证：store_id 或 store_name 至少有一个
    if (!value.store_id && !value.store_name) {
      return helpers.error('custom.storeRequired');
    }
    return value;
  }).messages({
    'custom.storeRequired': '门店ID或门店名称至少需要提供一个'
  }),

  update: Joi.object({
    store_id: Joi.number().integer().positive().optional(),
    store_name: Joi.string().min(1).max(100).optional(),
    record_date: Joi.date().optional(),
    year_month: Joi.string().pattern(/^\d{4}-\d{2}$/).optional(),
    water_usage: Joi.number().min(0).optional(),
    water_price: Joi.number().min(0).optional(),
    electricity_usage: Joi.number().min(0).optional(),
    electricity_price: Joi.number().min(0).optional(),
    water_cost: Joi.number().min(0).optional(),
    electricity_cost: Joi.number().min(0).optional(),
    total_cost: Joi.number().min(0).optional(),
    payment_status: Joi.string().valid('pending', 'paid', 'overdue').optional(),
    remark: Joi.string().allow('').optional(),
    notes: Joi.string().allow('').optional()
  })
};


// 分页验证规则
export const paginationValidation = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(10000).default(10),
  sort: Joi.string().optional(),
  order: Joi.string().valid('asc', 'desc').default('desc'),
  // 常见筛选字段（不同列表接口会用到，全部标记为可选以避免 400）
  search: Joi.string().allow('').optional(),
  status: Joi.string().optional(),
  region: Joi.string().optional(),
  store_id: Joi.number().integer().positive().optional(),
  store_name: Joi.string().allow('').optional(),
  year: Joi.alternatives().try(Joi.number().integer().min(2000).max(2100), Joi.string().pattern(/^\d{4}$/)).optional(),
  month: Joi.alternatives().try(Joi.number().integer().min(1).max(12), Joi.string().pattern(/^\d{1,2}$/)).optional(),
  year_month: Joi.string().pattern(/^\d{4}-\d{2}$/).optional(),
  utility_type: Joi.string().valid('water', 'electricity', 'gas').optional(),
  payment_status: Joi.string().valid('pending', 'paid', 'overdue').optional(),
  start_date: Joi.date().optional(),
  end_date: Joi.date().optional(),
  created_time: Joi.string().optional(),
  updated_time: Joi.string().optional()
});

// 统计查询验证规则
export const statisticsValidation = Joi.object({
  store_id: Joi.number().integer().positive().optional(),
  start_date: Joi.date().optional(),
  end_date: Joi.date().min(Joi.ref('start_date')).optional(),
  year: Joi.number().integer().min(2000).max(2100).optional(),
  month: Joi.number().integer().min(1).max(12).optional()
});

// 验证中间件
export const validate = (schema: Joi.ObjectSchema) => {
  return (req: any, res: any, next: any) => {
    const { error, value } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        error: error.details[0].message
      });
    }
    req.body = value;
    next();
  };
};

// 查询参数验证中间件
export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: any, res: any, next: any) => {
    // 允许额外的查询参数（避免前端附加 filter 导致 400）
    const { error, value } = schema.validate(req.query, { allowUnknown: true, stripUnknown: true });
    if (error) {
      return res.status(400).json({
        success: false,
        message: '查询参数验证失败',
        error: error.details[0].message
      });
    }
    req.query = value;
    next();
  };
};

