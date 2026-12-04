export default (req,res)=>{res.setHeader('Set-Cookie','ebd=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');res.status(200).json({ok:1})};
