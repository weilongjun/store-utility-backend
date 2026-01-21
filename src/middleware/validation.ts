import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.body);
    if (error) {
      res.status(400).json({
        success: false,
        message: '数据验证失败',
        error: error.details[0].message
      });
      return;
    }
    req.body = value;
    next();
  };
};

export const validateQuery = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const { error, value } = schema.validate(req.query, { allowUnknown: true, stripUnknown: true });
    if (error) {
      res.status(400).json({
        success: false,
        message: '查询参数验证失败',
        error: error.details[0].message
      });
      return;
    }
    req.query = value;
    next();
  };
};
