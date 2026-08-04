//////////////////////////////////////////////////////////////////////////////////////
// header
//////////////////////////////////////////////////////////////////////////////////////
var __BIGINT_RADIX = 10;

var __BIGINT_POWER = 7;

var __BIGINT_UNIT = Math.pow( __BIGINT_RADIX, __BIGINT_POWER );
var __BIGINT_UNIT_MINUS_1 = __BIGINT_UNIT - 1;
var __BIGINT_HALF_UNIT = __BIGINT_UNIT / 2;

var __BIGINT_JS_INT_MAX = Math.pow(2, 53);// 90 0719925 4740992

var __BIGINT_OVERFLOW_PROTECTION_THRESHOLD_MUL = __BIGINT_JS_INT_MAX - Math.pow( ( __BIGINT_UNIT - 1 ), 2 )
	- ( __BIGINT_UNIT - 1 ) - Math.floor ( __BIGINT_JS_INT_MAX / ( __BIGINT_UNIT * __BIGINT_UNIT ) );
var __BIGINT_OVERFLOW_PROTECTION_THRESHOLD_SQ = __BIGINT_JS_INT_MAX - Math.pow( ( __BIGINT_UNIT - 1 ), 2 ) * 2
	- ( __BIGINT_UNIT - 1 ) - Math.floor ( __BIGINT_JS_INT_MAX / ( __BIGINT_UNIT * __BIGINT_UNIT ) );

var __BIGINT_BIGGER_POWER = 15;
var __BIGINT_BIGGER_UNIT = Math.pow( __BIGINT_RADIX, __BIGINT_BIGGER_POWER );

var __BIGINT_MOZ = ( typeof navigator === "object" && typeof navigator.userAgent === "string" && navigator.userAgent.indexOf( "Gecko" ) > -1 );

var undefined = void 0;

//////////////////////////////////////////////////////////////////////////////////////
// constructor
//////////////////////////////////////////////////////////////////////////////////////
function Bigint( input ) {
	this.isBigint = true;
	this.table = [ 0 ];
	this.isNonNegative = true;
	if( !input ) return;

	var strInput;

	if( typeof input === "number" ) {
		if( input > 0 )
		{
			strInput = String( input );
		}
		else if( input > -1 )
		{
			return;
		}
		else
		{
			this.isNonNegative = false;
			strInput = String( Math.abs( input ) );
		}
	} else {
		strInput = String( input ).replace( /\s/g , "" );
		var posStart;
		switch( strInput.charAt( 0 ) ) {
			case "-": this.isNonNegative = false; posStart = 1; break;
			case "+": posStart = 1; break;
			default: posStart = 0; break;
		}

		while( strInput.charAt( posStart ) === "0" ) { posStart++; }
		var len = strInput.length;
		var posEnd = posStart;
		for( ; posEnd < len; posEnd++ ) {
			if( isNaN( strInput.charAt( posEnd ) ) ) break;
		}
		if( posStart === posEnd ) { 
			if( strInput.charAt( 0 ) === "0" || posStart > 1 ) { this.isNonNegative = true; return; }
			else { Bigint._error( "constructor", "Bad input : " + input ); return; }
		}
		strInput = strInput.substring( posStart, posEnd );
	}

	var nLength = strInput.length;
	var nLastIndex = Math.ceil( nLength / __BIGINT_POWER ) - 1;
	var nLastItemLength = nLength % __BIGINT_POWER || __BIGINT_POWER;

	this.table[ nLastIndex ] = Number( strInput.substr( 0, nLastItemLength ) );
	var pos = nLastItemLength;
	for( var i = nLastIndex - 1; i > -1; i--, pos += __BIGINT_POWER ) {
		this.table[ i ] = Number( strInput.substr( pos , __BIGINT_POWER ) );
	}
}

//////////////////////////////////////////////////////////////////////////////////////
// Bigint.fromHex
//////////////////////////////////////////////////////////////////////////////////////
Bigint.fromHex = function( input ) {
	if( !input ) return new Bigint( 0 );

	var strHex = String( input ).replace( /\s/ , "" );

	var bigResult = new Bigint( 0 );

	var posStart;

	switch( strHex.charAt( 0 ) ) {
		case "+": posStart = 1; break;
		case "-": posStart = 1; bigResult.isNonNegative = false; break;
		default: posStart = 0; break;
	}

	if( strHex.substr( posStart , 2 ).toLowerCase() === "0x" ) posStart += 2;

	strHex = strHex.substr( posStart );

	if( strHex.match( /[^0-9A-Fa-f]/ ) ) return Bigint._error( "fromHex" , "Bad input: " + input );

	var nPadding = 0;
	while( strHex.charAt( nPadding ) === "0" ) { nPadding++; }
	if( nPadding ) strHex = strHex.substr( nPadding );

	if( !strHex ) return new Bigint( 0 );

	var bigScalingFactor = new Bigint( 1 );
	var UNIT = Bigint.pow( 2 , 48 );
	for( var pos = strHex.length; pos > 0 ; pos -= 12, bigScalingFactor = Bigint._mul( bigScalingFactor, UNIT ) ) {
		var n = Number( "0x" + strHex.substring( pos - 12, pos ) );
		var bigTmp = Bigint._mul( new Bigint( n ), bigScalingFactor );
		bigResult = Bigint._add( bigResult, bigTmp );
	}
	return bigResult;
}

//////////////////////////////////////////////////////////////////////////////////////
// Bigint.serio & Bigint.prototype.copy
//////////////////////////////////////////////////////////////////////////////////////
Bigint.serio = function( input ) {
	if( input.isBigint ) return input;
	return new Bigint( input );
}

Bigint.prototype.copy = function() {
	var table1 = this.table;
	var len = table1.length;
	var table2 = new Array( len );
	for( var i = 0; i < len; i++ ) {
		table2[ i ] = table1[ i ];
	}
	var bigNew = new Bigint();
	bigNew.isNonNegative = this.isNonNegative;
	bigNew.table = table2;
	return bigNew;
}

Bigint._fromTable = function( table ) {
	var nTableLength = table.length;
	var n, nOverflow, nHigh, nSuperHigh;

	for( var i = 0; i < nTableLength; i++ ) {
		n = table[ i ];

		if( n >= __BIGINT_UNIT ) {
			table[ i ] = n % __BIGINT_UNIT;
			nOverflow = ( n - table[ i ] ) / __BIGINT_UNIT;
			if( nOverflow >= __BIGINT_UNIT ) {
				nHigh = nOverflow %  __BIGINT_UNIT;
				nSuperHigh = ( nOverflow - nHigh ) / __BIGINT_UNIT;
				table[ i + 1 ] += nHigh;
				table[ i + 2 ] += nSuperHigh;
			} else {
				table[ i + 1 ] += nOverflow;
			}
		}
	}
	if( table[ table.length - 1 ] === 0 ) table.length--;
	var bigResult = new Bigint();
	bigResult.table = table;
	return bigResult;
}

//////////////////////////////////////////////////////////////////////////////////////
// compare etc.
//////////////////////////////////////////////////////////////////////////////////////
Bigint._strcmp = function( strNumber1, strNumber2 ) {
	var nLength1 = strNumber1.length;
	var nLength2 = strNumber2.length;
	var a, b;
	if( nLength1 === nLength2 ) {
		for( var i = 0; i < nLength1; i += 15 ) {
			a = Number( strNumber1.substr( i, 15 ) );
			b = Number( strNumber2.substr( i, 15 ) );
			if( a !== b ) return a - b;
		}
		return 0;
	} else {
		for( var pos1 = 0; strNumber1.charAt( pos1 ) === "0"; pos1++ ) { nLength1--; }
		for( var pos2 = 0; strNumber2.charAt( pos2 ) === "0"; pos2++ ) { nLength2--; }
		if( nLength1 === nLength2 ) {
			for( ; pos1 < nLength1; pos1 += 15, pos2 += 15 ) {
				a = Number( strNumber1.substr( pos1, 15 ) );
				b = Number( strNumber2.substr( pos2, 15 ) );
				if( a !== b ) return a - b;
			}
			return 0;
		} else {
			return nLength1 - nLength2;
		}
	}
}

Bigint.prototype.isZero = function() {
	return ( this.table.length === 1 && !this.table[ 0 ] );
}

Bigint.prototype.isEven = function() {
	return !( this.table[ 0 ] & 1 );
}

Bigint.prototype.getLength = function() {
	var len_1 = this.table.length - 1;
	return len_1 * __BIGINT_POWER + String( this.table[ len_1 ] ).length;
}

Bigint.prototype.getWidth = Bigint.prototype.getDigits = Bigint.prototype.getLength;

Bigint.prototype.isEqualTo = function( compared ) {
	return this._isEqualTo( Bigint.serio( compared ) );
}

Bigint.prototype._isEqualTo = function( bigNumber ) {
	var table1 = bigNumber.table, table2 = this.table;
	var len = table1.length;
	if( len !== table2.length ) return false;
	for( var i = 0; i < len; i++ ) {
		if( table1[ i ] === table2[ i ] ) continue;
		else return false;
	}
	return true;
}

//////////////////////////////////////////////////////////////////////////////////////
// add.js
//////////////////////////////////////////////////////////////////////////////////////
Bigint._add = function( bigNumber1, bigNumber2 ) {
	var table1, table2;
	if( bigNumber1.table.length > bigNumber2.table.length ) {
		table1 = bigNumber1.table;
		table2 = bigNumber2.table;
	} else {
		table1 = bigNumber2.table;
		table2 = bigNumber1.table;
	}

	var nLength1 = table1.length, nLength2 = table2.length;
	var tableResult = new Array( nLength1 );

	var i = 0, flag = 0;
	for( ; i < nLength2; i++ ) {
		tableResult[ i ] = table1[ i ] + table2[ i ] + flag;
		if( tableResult[ i ] >= __BIGINT_UNIT ) {
			flag = 1;
			tableResult[ i ] -= __BIGINT_UNIT;
		} else {
			flag = 0;
		}
	}

	for( ; i < nLength1 && flag; i++ ) {
		tableResult[ i ] = table1[ i ] + flag;
		if( tableResult[ i ] === __BIGINT_UNIT ) {
			tableResult[ i ] = 0;
			flag = 1;
		} else {
			flag = 0;
		}
	}

	for( ; i < nLength1; i++ ) {
		tableResult[ i ] = table1[ i ];
	}

	if( flag ) tableResult[ i ] = 1;

	var bigResult = new Bigint();
	bigResult.table = tableResult;
	return bigResult;
}

Bigint.prototype._increment = function( smallNumber ) { // smallNumber should be <= __BIGINT_UNIT
	if( smallNumber === undefined ) smallNumber = 1;
	var table = this.table;
	table[ 0 ] += smallNumber;
	if( table[ 0 ] < __BIGINT_UNIT ) return;
	else table[ 0 ] -= __BIGINT_UNIT;
	var i = 1;
	var len = table.length;
	for( ; i < len; i++ ) {
		table[ i ]++;
		if( table[ i ] < __BIGINT_UNIT ) return;
		else table[ i ] = 0;
	}
	table[ i ] = 1;
}

///////////////////////////////////////////////////////////////////////////////
//	div
///////////////////////////////////////////////////////////////////////////////
Bigint.prototype.half = function() {
	var table = this.table;
	var nLastIndex = table.length - 1;
	var flag = false;
	for( var i = nLastIndex; i > -1; i-- ) {
		if( table[ i ] & 1 ) {
			table[ i ]--;
			table[ i ] >>= 1;
			if( flag ) table[ i ] += __BIGINT_HALF_UNIT;
			flag = true;
		} else {
			table[ i ] >>= 1;
			if( flag ) table[ i ] += __BIGINT_HALF_UNIT;
			flag = false;
		}
	}
	if( table[ nLastIndex ] === 0 && nLastIndex > 0 ) table.length--;
	return flag; // This function should return Boolean( is this odd? )
}

Bigint._tableHalf = function( table ) {
	var nLastIndex = table.length - 1;
	var flag = false;
	for( var i = nLastIndex; i > -1; i-- ) {
		if( table[ i ] & 1 ) {
			table[ i ]--;
			table[ i ] >>= 1;
			if( flag ) table[ i ] += __BIGINT_HALF_UNIT;
			flag = true;
		} else {
			table[ i ] >>= 1;
			if( flag ) table[ i ] += __BIGINT_HALF_UNIT;
			flag = false;
		}
	}
	if( table[ nLastIndex ] === 0 && nLastIndex > 0 ) table.length--;
	return flag; // This function should return Boolean( is this odd? )
}

Bigint._mod = function( bigDividend, bigDivisor ) {
	var nDividendLength = bigDividend.getLength();
	var nDivisorLength = bigDivisor.getLength();

	if( nDividendLength < nDivisorLength ) return bigDividend.copy();

	if( nDividendLength >= 65536 ) {
		if( nDivisorLength < 65536 ) return Bigint._qr_typeX( bigDividend, bigDivisor )[ 1 ];
		else return Bigint._qr_typeSS( bigDividend, bigDivisor )[ 1 ];
	}

	if( nDivisorLength <= 14 ) {
		var strResult = Bigint._mod_typeN( bigDividend.toDecimalString(), bigDivisor.toNumber() );
		return new Bigint( strResult );
	} else if( nDivisorLength < 295 ) { // 294 + GREEDINESS(14) = 308-digit < 2**1024 = 309 digit
		return Bigint._mod_typeF( bigDividend, bigDivisor );
	} else {
		return Bigint._mod_typeS( bigDividend, bigDivisor );
	}
}

///////////////////////////////////////////////////////////////////////////////
//	div----type N
///////////////////////////////////////////////////////////////////////////////
Bigint._qr_typeN = function( strDividend, nDivisor ) {
	var nDividendLength = strDividend.length;
	var strDividendHead = strDividend.substr( 0 , 15 );
	var pos = 15;
	var strQuotient = "";
	var q, r, nDigitsToEat, strRemainderTail;
	while( true ) {
		r = strDividendHead % nDivisor;
		q = ( strDividendHead - r ) / nDivisor;

		strDividendHead = ( r )? String( r ) : "" ;
		if( strQuotient ) strQuotient += Bigint._padding[ strRemainderTail.length ]( q );
		else strQuotient = String( q );
		if( pos >= nDividendLength ) break;
		nDigitsToEat = 15 - strDividendHead.length;
		strRemainderTail = strDividend.substr( pos, nDigitsToEat );
		strDividendHead += strRemainderTail;
		pos += nDigitsToEat;
	}
	if( !strQuotient ) strQuotient = "0";
	if( !strDividendHead ) strDividendHead = "0";
	return [ strQuotient, strDividendHead ];
}

Bigint._mod_typeN = function( strDividend, nDivisor ) {
	// nDivisor should be 14-digit or less
	var nDividendLength = strDividend.length;
	var strDividendHead = strDividend.substr( 0 , 15 );
	var pos = 15;
	while( true ) {
		var r = strDividendHead % nDivisor;
		if( pos >= nDividendLength ) return r;
		strDividendHead = ( r )? String( r ) : "";
		var nDigitsToEat = 15 - strDividendHead.length;
		strDividendHead += strDividend.substr( pos, nDigitsToEat );
		pos += nDigitsToEat;
	}
	return NaN;
}

///////////////////////////////////////////////////////////////////////////////
//	div----type F
///////////////////////////////////////////////////////////////////////////////
Bigint._mod_typeF = function( bigDividend, bigDivisor ) { // v3

	var strDividend = bigDividend.toDecimalString();
	var strDivisor = bigDivisor.toDecimalString();
	var nDividendLength = strDividend.length;
	var nDivisorLength = strDivisor.length;

	if( nDividendLength < nDivisorLength || nDividendLength === nDivisorLength && Bigint._strcmp( strDividend, strDivisor ) < 0 ) {
		return new Bigint( strDividend );
	}

	var GREEDINESS = 14; // 15 might be slightly better for middle-sized bigDivisor ( like 20 ~ 40 digit )

	var strDividendHead = strDividend.substr( 0 , strDivisor.length + GREEDINESS );
	var pos = nDivisorLength + GREEDINESS;
	var fQuotient, bigQuotient, bigProduct, strProduct, strRemainderHead;
	var q, fractional, correction, nDigitsToEat;

	for( var dummy=0; dummy < 5000; dummy++ ) {
		fQuotient = strDividendHead / strDivisor;
		q = Math.floor( fQuotient );

 		fractional = fQuotient - q;
		if( fractional < 0.00001 && q > 1 ) { q--; }

		bigQuotient = new Bigint( q );
		bigProduct = Bigint._mul( bigDivisor, bigQuotient );
		strProduct = bigProduct.toDecimalString();
		strRemainderHead = Bigint._strsub( strDividendHead , strProduct );

		correction = 0;
		while( strRemainderHead === undefined ) {
			correction++;
			
			strProduct = Bigint._strsub( strProduct, strDivisor );

			strRemainderHead = Bigint._strsub( strDividendHead , strProduct );

			if( correction > 10 ) return Bigint._error( "_mod_typeF", "failed to auto-correct: " + bigDividend + " / " + bigDivisor );
		}

		nDigitsToEat = strDivisor.length + GREEDINESS - strRemainderHead.length;
		strDividendHead = strRemainderHead + strDividend.substr( pos , nDigitsToEat );
		pos += nDigitsToEat;

		if( pos >= nDividendLength && Bigint._strcmp( strDividendHead, strDivisor ) < 0 ) {
			return new Bigint( strDividendHead );
		}
	}
	return Bigint._error("_mod_typeF", "too many loops for " + bigDividend + " / " + bigDivisor );
}

///////////////////////////////////////////////////////////////////////////////
//	div----type S ( Divisor : 295-digit or more, 65535-digit or less )
///////////////////////////////////////////////////////////////////////////////
Bigint._mod_typeS = function( bigDividend, bigDivisor ) {
	var strDividend = bigDividend.toDecimalString();
	var strDivisor = bigDivisor.toDecimalString();
	var nDividendLength = strDividend.length;
	var nDivisorLength = strDivisor.length;
	if( nDividendLength < nDivisorLength || nDividendLength === nDivisorLength && Bigint._strcmp( strDividend, strDivisor ) < 0 ) {
		return bigDivisor;
	}
	var DIVISOR_HEAD_LENGTH = 16;
	var strDivisorHead = strDivisor.substr( 0 , DIVISOR_HEAD_LENGTH );
	var GREEDINESS = 14;
	var DIMINISHED_DIVIDEND_HEAD_LENGTH = DIVISOR_HEAD_LENGTH + GREEDINESS;
	var strDividendHead = strDividend.substr( 0 ,  nDivisorLength + GREEDINESS );
	var pos = nDivisorLength + GREEDINESS;
	var cuteness = pos - strDividendHead.length;
	var strDividendHeadDiminished;
	var fQuotient, bigQuotient, bigProduct, strProduct, strRemainderHead;
	var correction, nDigitsToEat;

	for( var dummy=0; dummy < 5000; dummy++ ) {
		strDividendHeadDiminished = strDividendHead.substr( 0 , DIMINISHED_DIVIDEND_HEAD_LENGTH - cuteness );
		fQuotient = strDividendHeadDiminished / strDivisorHead;
		bigQuotient = new Bigint( Math.floor( fQuotient ) );
		bigProduct = Bigint._mul( bigDivisor, bigQuotient );
		strProduct = bigProduct.toDecimalString();
		strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
		correction = 0;
		while( strRemainderHead === undefined ) {
			correction++;
			strProduct = Bigint._strsub( strProduct, strDivisor );
			strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
			if( correction > 10 ) return Bigint._error("_mod_typeS", "failed to auto-correct: " + bigDividend + " / " + bigDivisor);
		}
		nDigitsToEat = nDivisorLength + GREEDINESS - strRemainderHead.length;
		strDividendHead = strRemainderHead + strDividend.substr( pos , nDigitsToEat );
		pos += nDigitsToEat;

		if( pos >= nDividendLength && Bigint._strcmp( strDividendHead, strDivisor ) < 0 ) {
			return new Bigint( strDividendHead );
		}
		cuteness = nDivisorLength + GREEDINESS - strDividendHead.length;
	}
	return Bigint._error( "_mod_typeS" , "too many loops for " + bigDividend + " / " + bigDivisor );
}

///////////////////////////////////////////////////////////////////////////////
//	div----misc
///////////////////////////////////////////////////////////////////////////////
Bigint._strdiv_typeS = function( strDividend, strDivisor, bListContext ) {
	var nDividendLength = strDividend.length;
	var nDivisorLength = strDivisor.length;
	var bigDivisor = new Bigint( strDivisor );
	var DIVISOR_HEAD_LENGTH = 16;
	var strDivisorHead = strDivisor.substr( 0 , DIVISOR_HEAD_LENGTH );
	var GREEDINESS = 14;
	var DIMINISHED_DIVIDEND_HEAD_LENGTH = DIVISOR_HEAD_LENGTH + GREEDINESS;
	var strDividendHead = strDividend.substr( 0 , nDivisorLength + GREEDINESS );
	var pos = nDivisorLength + GREEDINESS;
	var cuteness = pos - strDividendHead.length; // always 0 unless strDividend is so short that pos > its length

	var strResultQ = "";

	var strDividendHeadDiminished;
	var fQuotient, bigQuotient, bigProduct, strProduct, strRemainderHead;
	var correction, nDigitsToEat, tmppos;

	for( var dummy=0; dummy < 5000; dummy++ ) {
		strDividendHeadDiminished = strDividendHead.substr( 0 , DIMINISHED_DIVIDEND_HEAD_LENGTH - cuteness );
		fQuotient = strDividendHeadDiminished / strDivisorHead;
		bigQuotient = new Bigint( Math.floor( fQuotient ) );
		strProduct = Bigint._mul( bigDivisor, bigQuotient ).toDecimalString();
		strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
		correction = 0;
		while( strRemainderHead === undefined ) {
			correction++;
			bigQuotient._decrement( 1 );
			strProduct = Bigint._strsub( strProduct, strDivisor );
			strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
			if( correction > 10 ) {
				return Bigint._error( "_strdiv_typeS", "negative auto-correction failed" );
			}
		}
		if( !correction ) {
			while( Bigint._strcmp( strRemainderHead, strDivisor ) >= 0 ) {
				correction++;
				bigQuotient._increment( 1 );
				strRemainderHead = Bigint._strsub( strRemainderHead , strDivisor );
				if( correction > 10 ) {
					return Bigint._error( "_strdiv_typeS", "positive auto-correction failed" );
				}
			}
		}
		strResultQ += bigQuotient.toDecimalString();

		var nLeftoverDigits = strRemainderHead.length;

		if( !nLeftoverDigits ) {
			while( "0" === strDividend.charAt( pos ) ) {
				strResultQ += "0";
				pos++;
			}
		}
		nDigitsToEat = ( nDivisorLength + GREEDINESS ) - nLeftoverDigits;
		strDividendHead = strRemainderHead + strDividend.substr( pos , nDigitsToEat );
		pos += nDigitsToEat;

		var max = strDividendHead.length;
		for( tmppos = nLeftoverDigits + 1; tmppos <= max; tmppos++ ) {
			if( Bigint._strcmp( strDividendHead.substring( 0, tmppos ), strDivisor ) >= 0 ) {
				break;
			} else {
				strResultQ += "0";
			}
		}

		if( pos >= nDividendLength && Bigint._strcmp( strDividendHead, strDivisor ) < 0 ) {
			 if( bListContext ) return [ strResultQ , strDividendHead ];
			 else return strResultQ;
		}
		cuteness = nDivisorLength + GREEDINESS - strDividendHead.length;
	}
	return Bigint._error("_strdiv" , "too many loops" );
}

Bigint._strdiv_typeF = function( strDividend, strDivisor, bListContext ) {
	var nDividendLength = strDividend.length;
	var nDivisorLength = strDivisor.length;
	var bigDivisor = new Bigint( strDivisor );
	var GREEDINESS = 14;
	var strDividendHead = strDividend.substr( 0 , nDivisorLength + GREEDINESS );
	var pos = nDivisorLength + GREEDINESS;
	var strResultQ = "";

	var fQuotient, bigQuotient, bigProduct, strProduct, strRemainderHead;
	var correction, nDigitsToEat, tmppos;

	for( var dummy=0; dummy < 5000; dummy++ ) {
		fQuotient = strDividendHead / strDivisor;
		bigQuotient = new Bigint( Math.floor( fQuotient ) );
		bigProduct = Bigint._mul( bigDivisor, bigQuotient )
		strProduct = bigProduct.toDecimalString();
		strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
		correction = 0;
		while( strRemainderHead === undefined ) {
			correction++;
			bigQuotient._decrement( 1 );
			strProduct = Bigint._strsub( strProduct, strDivisor );
			strRemainderHead = Bigint._strsub( strDividendHead , strProduct );
			if( correction > 10 ) {
				return Bigint._error( "_strdiv_typeF", "negative auto-correction failed" );
			}
		}
		if( !correction ) {
			while( Bigint._strcmp( strRemainderHead, strDivisor ) >= 0 ) {
				correction++;
				bigQuotient._increment( 1 );
				strRemainderHead = Bigint._strsub( strRemainderHead , strDivisor );
				if( correction > 10 ) {
					return Bigint._error( "_strdiv_typeF", "positive auto-correction failed" );
				}
			}
		}
		strResultQ += bigQuotient.toDecimalString();

		var nLeftoverDigits = strRemainderHead.length;

		if( !nLeftoverDigits ) {
			while( "0" === strDividend.charAt( pos ) ) {
				strResultQ += "0";
				pos++;
			}
		}
		nDigitsToEat = ( nDivisorLength + GREEDINESS ) - nLeftoverDigits;
		strDividendHead = strRemainderHead + strDividend.substr( pos , nDigitsToEat );
		pos += nDigitsToEat;

		var max = strDividendHead.length;
		for( tmppos = nLeftoverDigits + 1; tmppos <= max; tmppos++ ) {
			if( Bigint._strcmp( strDividendHead.substring( 0, tmppos ), strDivisor ) >= 0 ) {
				break;
			} else {
				strResultQ += "0";
			}
		}

		if( pos >= nDividendLength && Bigint._strcmp( strDividendHead , strDivisor ) < 0 ) {
			if( bListContext ) return [ strResultQ , strDividendHead ];
			else return strResultQ;
		}
	}
	return Bigint._error("_strdiv_typeF", "too many loops" );
}

Bigint._qr_typeX = function( bigDividend, bigDivisor ) {
	var originalTable = bigDividend.table;
	var META_GREEDINESS = 120;
	var nWorkSize = Math.ceil( originalTable.length / META_GREEDINESS );
	var pQuotientParts = new Array( nWorkSize ); // Resulted Quotient Strings, like 60000 digits for each

	var nDividendLength = bigDividend.getLength(); // Can be >= 65536
	var strDivisor = bigDivisor.toDecimalString();
	var nDivisorLength = strDivisor.length; // must be < 65536

	var FN_STRDIV = ( nDivisorLength < 295 )? Bigint._strdiv_typeF : Bigint._strdiv_typeS ;
	var nLastIndex = originalTable.length - 1;

	var tmppos, tmpstr;

	var nQuotientLength = 0;

	var strDividendHead = "";

	for( var i = 0; i < nWorkSize; i++ ) {
		if(i%4===0) {
			_progress_ = Math.floor( i / nWorkSize * 100 ) + "% ";
			if(__BIGINT_MOZ) document.__BIGINT_HTML_FORM.output.value += _progress_ ;
			else defaultStatus += _progress_ ;
		}
		var nStartIndex = nLastIndex - i * META_GREEDINESS;
		var nEndIndex = nStartIndex - META_GREEDINESS + 1;
		if( nEndIndex < 0 ) nEndIndex = 0;
		var nWorkLength = nStartIndex - nEndIndex + 1;

		if( strDividendHead ) {
			strDividendHead += __BIGINT_FN_PADDING( originalTable[ nStartIndex ] );
		} else {
			strDividendHead = String( originalTable[ nStartIndex ] );
		}

		for( var j = 1; j < nWorkLength; j++ ) {
			strDividendHead += __BIGINT_FN_PADDING( originalTable[ nStartIndex - j ] );
		}

		if( i >= 1 ) {
			var endpos = strDividendHead.length;
			for( ; tmppos < endpos; tmppos++ ) {
				tmpstr += strDividendHead.charAt( tmppos );
				if( Bigint._strcmp( tmpstr, strDivisor ) >= 0 ) break;
				pQuotientParts[ i - 1 ] += "0";
				nQuotientLength++;
			}
		}
		tmpstr = null;

		var tmpQR = FN_STRDIV( strDividendHead, strDivisor, true );

		pQuotientParts[ i ] = tmpQR[ 0 ];
		strDividendHead = ( tmpQR[ 1 ] === "0" )? "" : tmpQR[ 1 ] ;

		tmppos = strDividendHead.length;
		tmpstr = strDividendHead;

		tmpQR.length = 0;
		tmpQR = null;
		nQuotientLength += pQuotientParts[ i ].length;
	}
	strDivisor = null;

	var nTableSizeQ = Math.ceil( nQuotientLength / 7 );

	var tableQ = new Array( nTableSizeQ );
	var nLastItemLength = nQuotientLength % 7;
	if( nLastItemLength === 0 ) nLastItemLength = 7;
	var idx = nTableSizeQ - 1; // last index

	tableQ[ idx-- ] = Number( pQuotientParts[ 0 ].substr( 0 , nLastItemLength ) );
	var pos = nLastItemLength; // 1 2 3 4 5 6 or 7
	for( i = 0; i < nWorkSize; i++ ) {
		var len = pQuotientParts[ i ].length - pos;
		var nSteps = Math.floor( len / 7 );
		var r = len - nSteps * 7;
		for( j = 0; j < nSteps; j++ ) {
			tableQ[ idx-- ] = Number( pQuotientParts[ i ].substr( pos, 7 ) );
			pos += 7;
		}
		if( r === 0 ) { // Especially this should be true for the last i
			pos = 0;
		} else {
			tmpstr = pQuotientParts[ i ].substr( pos, r );
			pos = 7 - r; // 1 2 3 4 5 or 6
			tableQ[ idx-- ] = Number( tmpstr + pQuotientParts[ i + 1 ].substr( 0 , pos ) );
		}

		pQuotientParts[ i ] = null;
	}

	pQuotientParts.length = 0;
	pQuotientParts = null;
	var bigR = new Bigint( strDividendHead );
	strDividendHead = null;
	var bigQ = new Bigint();
	bigQ.table = tableQ;

if(__BIGINT_MOZ) document.__BIGINT_HTML_FORM.output.value += "100% :D" ;
else defaultStatus += "100% :D" ;

	return [ bigQ , bigR ];
}

///////////////////////////////////////////////////////////////////////////////
//	mul
///////////////////////////////////////////////////////////////////////////////
Bigint._mul = function( bigNumber1, bigNumber2 ) {
	var table1 = bigNumber1.table, table2 = bigNumber2.table;
	var nLength1 = table1.length, nLength2 = table2.length;
	var nMaxLength = nLength1 + nLength2;
	var tableResult = new Array( nMaxLength );

	for( var i = 0; i < nMaxLength; i++ ) tableResult[ i ] = 0;

	var k;
	for( i = 0; i < nLength1; i++ ) {
		for( var j = 0; j < nLength2; j++ ) {
			k = i + j;
			tableResult[ k ] += table1[ i ] * table2[ j ];
			if( tableResult[ k ] > __BIGINT_OVERFLOW_PROTECTION_THRESHOLD_MUL ) { // See the header of core.js
				Bigint._tweakOverflow( tableResult, k );
			}
		}
	}
	return Bigint._fromTable( tableResult );
}

Bigint._mul_lite = function( bigNumber1, bigNumber2 ) { // At least one of the two should be 630-digit or less for __BIGINT_RADIX = 7
	var table1 = bigNumber1.table, table2 = bigNumber2.table;
	var nLength1 = table1.length, nLength2 = table2.length;
	var nMaxLength = nLength1 + nLength2;
	var tableResult = new Array( nMaxLength );

	for( var i = 0; i < nMaxLength; i++ ) tableResult[ i ] = 0;

	for( i = 0; i < nLength1; i++ ) {
		for( var j = 0; j < nLength2; j++ ) {
			tableResult[ i + j ] += table1[ i ] * table2[ j ];
		}
	}
	return Bigint._fromTable( tableResult );
}

Bigint._square = function( bigNumber ) {
	var table = bigNumber.table;
	var nLength = table.length;
	var nMaxLength = nLength * 2;
	var tableResult = new Array( nMaxLength );
	for( var i = 0; i < nMaxLength; i++ ) tableResult[ i ] = 0;
	var nProduct, k;
	for( i = 0; i < nLength; i++ ) {
		for( var j = i; j < nLength; j++ ) {
			nProduct = table[ i ] * table[ j ];
			k = i + j;
			tableResult[ k ] += ( i < j )? nProduct * 2 : nProduct ;
			if( tableResult[ k ] > __BIGINT_OVERFLOW_PROTECTION_THRESHOLD_SQ ) { // See the header of core.js
				Bigint._tweakOverflow( tableResult, k );
			}
		}
	}
	return Bigint._fromTable( tableResult );
}

Bigint._square_lite = function( bigNumber ) { // Input should be 630-digit or less
	var table = bigNumber.table;
	var nLength = table.length;
	var nMaxLength = nLength * 2;
	var tableResult = new Array( nMaxLength );
	for( var i = 0; i < nMaxLength; i++ ) tableResult[ i ] = 0;
	var nProduct;
	for( i = 0; i < nLength; i++ ) {
		for( var j = i; j < nLength; j++ ) {
			nProduct = table[ i ] * table[ j ];
			tableResult[ i + j ] += ( i < j )? nProduct * 2 : nProduct ;
		}
	}
	return Bigint._fromTable( tableResult );
}

Bigint._tweakOverflow = function( table, k ) {
	var tmp = table[ k ];
	var nLow = tmp % __BIGINT_UNIT;
	tmp = ( tmp - nLow ) / __BIGINT_UNIT;

	table[ k ] = nLow;

	var nHigh = tmp % __BIGINT_UNIT;
	var nSuperHigh = ( tmp - nHigh ) / __BIGINT_UNIT;

	if( nHigh ) table[ k + 1 ] += nHigh;
	if( nSuperHigh ) table[ k + 2 ] += nSuperHigh;
}

Bigint.pow = function( base, power ) {
	var bigBase = Bigint.serio( base );
	var bigPower = Bigint.serio( power );

	if( bigPower.isZero() ) return new Bigint(1);
	else if( bigBase.isZero() ) return new Bigint(0);

	if( !bigPower.isNonNegative ) {
		if( bigBase.isEqualTo(1) ) return new Bigint(1);
		else return new Bigint(0);
	}

	var bigResult = Bigint._pow( bigBase, bigPower );
	if( !bigBase.isNonNegative && bigPower.isEven() ) bigResult.isNonNegative = false;
	return bigResult;
}

Bigint._pow = function( bigBase, bigPower ) {
	var strBinary = bigPower.toBinaryString();

	var lastIndex = strBinary.length - 1;
	var bigWork = bigBase.copy();
	var bigResult = ( strBinary.charAt( lastIndex )  === "1" )? bigBase.copy() : new Bigint(1);
	for( var i = lastIndex - 1; i >= 0; i-- ) {
		bigWork =  (bigWork.table.length < 91)? Bigint._square_lite( bigWork ) :  Bigint._square( bigWork );
		if( strBinary.charAt(i) === "1" ) {
			bigResult = (bigWork.table.length < 91)? Bigint._mul_lite( bigResult, bigWork ) : Bigint._mul( bigResult, bigWork );
		}
	}
	return bigResult;
}

Bigint._powmod = function( bigBase, bigPower, bigModulus ) {
	var strBinary = bigPower.toBinaryString();
	var lastIndex = strBinary.length - 1;
	var bigWork = bigBase.copy(); // !!!
	var bigResult = ( strBinary.charAt( lastIndex ) === "1" )? bigBase.copy() : new Bigint(1);

	for( var i = lastIndex - 1; i > -1; i-- ) {
		bigWork = Bigint._square( bigWork );
		bigWork = Bigint._mod( bigWork, bigModulus );

		if( strBinary.charAt(i) === "1" ) {
			bigResult = Bigint._mul( bigResult, bigWork );
			bigResult = Bigint._mod( bigResult, bigModulus );
		}
	}
	return bigResult;
}

///////////////////////////////////////////////////////////////////////////////
//	sub
///////////////////////////////////////////////////////////////////////////////
Bigint.prototype._decrement = function( n ) {
	if( n === undefined ) n = 1;
	var table = this.table;
	if( table.length > 1 ) {
		table[ 0 ] -= n;
		if( table[ 0 ] < 0 ) {
			table[ 0 ] += __BIGINT_UNIT;
			for( var i = 1; table[ i ] === 0; i++ ) table[ i ] = __BIGINT_UNIT_MINUS_1;
			table[ i ]--;
			if( table[ i ] === 0 ) table.length--;
		}
	} else { // this.table.length === 1
		if( table[ 0 ] >= n ) {
			table[ 0 ] -= n;
		} else {
			table[ 0 ] = n - table[ 0 ];
			this.isNonNegative = false;
		}
	}
}

Bigint._strsub = function ( strNumber1, strNumber2 ) {
	var pos1 = strNumber1.length;
	var pos2 = strNumber2.length;

	if( pos1 < pos2 ) return undefined;

	var biggerTable = new Array();

	var n1, n2;
	var flag = 0;
	var i = 0;
	for( ; pos2 > 0; i++, pos1 -= 15, pos2 -= 15 ) {
		n1 = Number( strNumber1.substring( pos1 - 15, pos1 ) );
		n2 = Number( strNumber2.substring( pos2 - 15, pos2 ) );
		biggerTable[ i ] = n1 - ( n2 + flag );
		
		if( biggerTable[ i ] >= 0 ) {
			flag = 0;
		} else {
			biggerTable[ i ] += __BIGINT_BIGGER_UNIT;
			flag = 1;
		}
	}

	if( flag ) {
		for( ; pos1 > 0; i++ ) {
			n1 = Number( strNumber1.substring( pos1 - 15, pos1 ) );
			pos1 -= 15;
			if( n1 > 0 ) {
				biggerTable[ i ] = n1 - 1;
				flag = 0;
				break;
			} else {
				biggerTable[ i ] = __BIGINT_BIGGER_UNIT - 1;
			}
		}
		if( flag ) {
			return undefined;
		}
	}

	var nLastIndex = biggerTable.length - 1;

	var strResult;
	if( pos1 > 0 ) {
		strResult = strNumber1.substring( 0 , pos1 ) + Bigint._paddingBigger( biggerTable[ nLastIndex ] );
	} else {
		while( !biggerTable[ nLastIndex ] ) {
			nLastIndex--;
			if( nLastIndex < 0 ) return "";
		}
		strResult = String( biggerTable[ nLastIndex ] );
	}

	for( i = nLastIndex - 1; i >= 0; i-- ) {
		strResult += Bigint._paddingBigger( biggerTable[ i ] );
	}
	return strResult;
}

///////////////////////////////////////////////////////////////////////////////
//	Padding
///////////////////////////////////////////////////////////////////////////////
Bigint._padding1 = function( n ) {
	var strNumber = String( n );
	if( strNumber.length === 1 ) return strNumber;
	else return Bigint._error("_padding","bad input: " + n );
}

Bigint._padding2 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 2: return       strNumber;
		case 1: return "0" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding3 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 3: return        strNumber;
		case 2: return "0"  + strNumber;
		case 1: return "00" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding4 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 4: return         strNumber;
		case 3: return "0"   + strNumber;
		case 2: return "00"  + strNumber;
		case 1: return "000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding5 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 5: return            strNumber;
		case 4: return "0"    + strNumber;
		case 3: return "00"   + strNumber;
		case 2: return "000"  + strNumber;
		case 1: return "0000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding6 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 6: return           strNumber;
		case 5: return "0"     + strNumber;
		case 4: return "00"    + strNumber;
		case 3: return "000"   + strNumber;
		case 2: return "0000"  + strNumber;
		case 1: return "00000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding7 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 7: return            strNumber;
		case 6: return "0"      + strNumber;
		case 5: return "00"     + strNumber;
		case 4: return "000"    + strNumber;
		case 3: return "0000"   + strNumber;
		case 2: return "00000"  + strNumber;
		case 1: return "000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding8 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case  8: return             strNumber;
		case  7: return "0"       + strNumber;
		case  6: return "00"      + strNumber;
		case  5: return "000"     + strNumber;
		case  4: return "0000"    + strNumber;
		case  3: return "00000"   + strNumber;
		case  2: return "000000"  + strNumber;
		case  1: return "0000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}
Bigint._padding9 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case  9: return              strNumber;
		case  8: return "0"        + strNumber;
		case  7: return "00"       + strNumber;
		case  6: return "000"      + strNumber;
		case  5: return "0000"     + strNumber;
		case  4: return "00000"    + strNumber;
		case  3: return "000000"   + strNumber;
		case  2: return "0000000"  + strNumber;
		case  1: return "00000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}
Bigint._padding10 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 10: return               strNumber;
		case  9: return "0"         + strNumber;
		case  8: return "00"        + strNumber;
		case  7: return "000"       + strNumber;
		case  6: return "0000"      + strNumber;
		case  5: return "00000"     + strNumber;
		case  4: return "000000"    + strNumber;
		case  3: return "0000000"   + strNumber;
		case  2: return "00000000"  + strNumber;
		case  1: return "000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding11 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 11: return                strNumber;
		case 10: return "0"          + strNumber;
		case  9: return "00"         + strNumber;
		case  8: return "000"        + strNumber;
		case  7: return "0000"       + strNumber;
		case  6: return "00000"      + strNumber;
		case  5: return "000000"     + strNumber;
		case  4: return "0000000"    + strNumber;
		case  3: return "00000000"   + strNumber;
		case  2: return "000000000"  + strNumber;
		case  1: return "0000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding12 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 12: return                 strNumber;
		case 11: return "0"           + strNumber;
		case 10: return "00"          + strNumber;
		case  9: return "000"         + strNumber;
		case  8: return "0000"        + strNumber;
		case  7: return "00000"       + strNumber;
		case  6: return "000000"      + strNumber;
		case  5: return "0000000"     + strNumber;
		case  4: return "00000000"    + strNumber;
		case  3: return "000000000"   + strNumber;
		case  2: return "0000000000"  + strNumber;
		case  1: return "00000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding13 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 13: return                  strNumber;
		case 12: return "0"            + strNumber;
		case 11: return "00"           + strNumber;
		case 10: return "000"          + strNumber;
		case  9: return "0000"         + strNumber;
		case  8: return "00000"        + strNumber;
		case  7: return "000000"       + strNumber;
		case  6: return "0000000"      + strNumber;
		case  5: return "00000000"     + strNumber;
		case  4: return "000000000"    + strNumber;
		case  3: return "0000000000"   + strNumber;
		case  2: return "00000000000"  + strNumber;
		case  1: return "000000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding14 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 14: return                   strNumber;
		case 13: return "0"             + strNumber;
		case 12: return "00"            + strNumber;
		case 11: return "000"           + strNumber;
		case 10: return "0000"          + strNumber;
		case  9: return "00000"         + strNumber;
		case  8: return "000000"        + strNumber;
		case  7: return "0000000"       + strNumber;
		case  6: return "00000000"      + strNumber;
		case  5: return "000000000"     + strNumber;
		case  4: return "0000000000"    + strNumber;
		case  3: return "00000000000"   + strNumber;
		case  2: return "000000000000"  + strNumber;
		case  1: return "0000000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding15 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 15: return                    strNumber;
		case 14: return "0"              + strNumber;
		case 13: return "00"             + strNumber;
		case 12: return "000"            + strNumber;
		case 11: return "0000"           + strNumber;
		case 10: return "00000"          + strNumber;
		case  9: return "000000"         + strNumber;
		case  8: return "0000000"        + strNumber;
		case  7: return "00000000"       + strNumber;
		case  6: return "000000000"      + strNumber;
		case  5: return "0000000000"     + strNumber;
		case  4: return "00000000000"    + strNumber;
		case  3: return "000000000000"   + strNumber;
		case  2: return "0000000000000"  + strNumber;
		case  1: return "00000000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding16 = function( n ) {
	var strNumber = String( n );
	switch( strNumber.length ) {
		case 16: return                     strNumber;
		case 15: return "0"               + strNumber;
		case 14: return "00"              + strNumber;
		case 13: return "000"             + strNumber;
		case 12: return "0000"            + strNumber;
		case 11: return "00000"           + strNumber;
		case 10: return "000000"          + strNumber;
		case  9: return "0000000"         + strNumber;
		case  8: return "00000000"        + strNumber;
		case  7: return "000000000"       + strNumber;
		case  6: return "0000000000"      + strNumber;
		case  5: return "00000000000"     + strNumber;
		case  4: return "000000000000"    + strNumber;
		case  3: return "0000000000000"   + strNumber;
		case  2: return "00000000000000"  + strNumber;
		case  1: return "000000000000000" + strNumber;
		default: return Bigint._error("_padding","bad input: " + n );
	}
}

Bigint._padding = [
	undefined,
	Bigint._padding1 ,
	Bigint._padding2 ,
	Bigint._padding3 ,
	Bigint._padding4 ,
	Bigint._padding5 ,
	Bigint._padding6 ,
	Bigint._padding7 ,
	Bigint._padding8 ,
	Bigint._padding9 ,
	Bigint._padding10 ,
	Bigint._padding11 ,
	Bigint._padding12 ,
	Bigint._padding13 ,
	Bigint._padding14 ,
	Bigint._padding15 ,
	Bigint._padding16
];

Bigint._paddingBigger = Bigint._padding15;

var __BIGINT_FN_PADDING = Bigint._padding7;

///////////////////////////////////////////////////////////////////////////////
//	io
///////////////////////////////////////////////////////////////////////////////
Bigint.prototype.toDecimalString = function( bWithSign ) {
	var lastIndex = this.table.length-1;
	var strResult = "";
	if( bWithSign && !this.isNonNegative ) strResult = "-";
	strResult += this.table[ lastIndex ];

	for( var i = lastIndex - 1; i > -1; i-- ) {
		strResult += __BIGINT_FN_PADDING( this.table[i] );
	}
	return strResult;
}

Bigint.prototype.toBinaryString = function( bWithSign ) {
	var bigWork = this.copy();
	var table = bigWork.table;
	var strResult = "";

	do {
		if( Bigint._tableHalf( table ) ) {
			strResult = "1" + strResult;
		} else {
			strResult = "0" + strResult;
		}
	} while( table.length > 1 || table[0] );

	if( this.isNonNegative || !bWithSign ) return strResult;
	else return "-" + strResult;
}

Bigint.prototype.toNumber = function() {
	return Number( this.toDecimalString( true ) );
}

Bigint._debug = function(str1, str2) {
	var strMessage = "DEBUG: ";
	if( str2 === undefined ) {
		strMessage += str1;
	} else {
		strMessage += str1 + " : " + str2;
	}

	if( typeof document !== "undefined" &&  typeof document.__BIGINT_HTML_FORM !== "undefined"  ) {
		if( str1 === undefined && str2 === undefined ) document.__BIGINT_HTML_FORM.debug.value = "";
		else
		document.__BIGINT_HTML_FORM.debug.value += strMessage + "\n";
	} else {
		document.write( "<p>" + strMessage + "<\/p>" );
	}
}

if( typeof _debug === "undefined" ){ var _debug = Bigint._debug; }

Bigint._error = function ( strFunctionName, strDescription ) {
	var strMessage = "ERROR: " + strFunctionName + "(): " + strDescription;
	if( typeof document !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM.output !== "undefined" ) {
			document.__BIGINT_HTML_FORM.output.value = strMessage;
	} else {
		alert( strMessage );
	}

	Bigint._debug( strMessage );

	var dummy = Bigint.no_such_function(1);

	return undefined;
}

Bigint._progress = function( str ) {
	if( typeof document !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM.output !== "undefined" ) {

		var p = document.__BIGINT_HTML_FORM.output;
		if( str === undefined ) p.value = "";
		else {
			p.value += str;
			if( p.value.length % 80 === 79 ) p.value += "\n";
			if( typeof defaultStatus !== "undefined" ) {
				var pos = p.value.lastIndexOf("\n");
				defaultStatus = p.value.substr( pos + 1 );
			}
		}
	}
}

if( typeof _progress === "undefined" ) { var _progress = Bigint._progress; }

Bigint.output = function( str ) {
	if( typeof document !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM !== "undefined"
		&& typeof document.__BIGINT_HTML_FORM.output !== "undefined" ) {

		if( str === void 0 )  document.__BIGINT_HTML_FORM.output.value = "";
		else document.__BIGINT_HTML_FORM.output.value += str;
	}
	else {
		Bigint._debug( "IO Error" , "Bigint.output" );
	}
}

Bigint._timing = function( argument, argument2 ) {
	var objDate = new Date();
	var t = objDate.getTime();

	if( typeof _timing.t0 === "undefined" || argument === 0 ) {
		_timing.t0 = t;
		_timing.totalCost = 0;
		return true;
	} else {
		var cost = t - _timing.t0;
		_timing.t0 = t;
		_timing.totalCost += cost;

		if( argument === undefined ) {
			Bigint._debug( "* Cost: " + cost + " ms");
			return cost;
		} else if( argument === "total" ) {
			var total = _timing.totalCost;
			Bigint._debug( "** Total Cost: " + total/1000 + " seconds");
			_timing.totalCost = 0;
			_timing.t0 = undefined;
			return total;
		} else {
			if( argument2 !== undefined ) argument += " : " + argument2;
			Bigint._debug( "*Cost ( " + argument + " ): " + cost + " ms");
			return cost;
		}
	}
}

if( typeof _timing === "undefined" ) { var _timing = Bigint._timing; }

_timing(0);
_timing.totalCost = 0;