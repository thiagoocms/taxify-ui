import { isVerificationRequired } from './signup.model';

describe('isVerificationRequired', () => {
  it('true explícito exige verificação', () => expect(isVerificationRequired({ verificationRequired: true })).toBeTrue());
  it('false explícito dispensa', () => expect(isVerificationRequired({ verificationRequired: false })).toBeFalse());
  it('campo ausente (backend antigo) exige', () => expect(isVerificationRequired({})).toBeTrue());
  it('resposta nula exige', () => expect(isVerificationRequired(null)).toBeTrue());
});
